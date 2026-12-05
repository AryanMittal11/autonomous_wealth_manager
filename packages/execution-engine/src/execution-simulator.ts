import type { PrismaClient } from "@awm/database";
import type { ExecutionOutcome, ExecutionRequest } from "@awm/domain";
import {
  computeTradeSettlement,
  computeWeightedAvgCostBasis,
} from "@awm/financial-engine";
import {
  D,
  InsufficientCashError,
  InsufficientPositionError,
  OrderAlreadyProcessedError,
  ZERO,
  ComplianceViolationError,
} from "@awm/shared";

interface LockedPortfolioRow {
  id: string;
  clientId: string;
  cashBalance: string;
  accruedFees: string;
}

interface LockedPositionRow {
  id: string;
  quantity: string;
  avgCostBasis: string;
}

/**
 * Executes an APPROVED TradeOrder with all-or-nothing semantics inside a single
 * PostgreSQL transaction using:
 * 1. Pessimistic row lock (SELECT ... FOR UPDATE) on Portfolio (and Position).
 * 2. Conditional order state transition (APPROVED -> EXECUTING -> EXECUTED).
 * 3. Atomic updates to Portfolio, Position, TradeFill, Transaction, and AuditEvent.
 */
export async function executeApprovedOrder(
  prisma: PrismaClient,
  req: ExecutionRequest,
): Promise<ExecutionOutcome> {
  return prisma.$transaction(
    async (tx) => {
    // 1. Lock portfolio row to serialize concurrent trades on the same portfolio
    const lockedPortfolios = await tx.$queryRaw<LockedPortfolioRow[]>`
      SELECT id, "clientId", "cashBalance"::text, "accruedFees"::text
      FROM "Portfolio"
      WHERE id = ${req.portfolioId}::uuid
      FOR UPDATE
    `;
    const portfolio = lockedPortfolios[0];
    if (!portfolio || portfolio.clientId !== req.clientId) {
      throw new ComplianceViolationError(
        `Client isolation breach for portfolio ${req.portfolioId}`,
      );
    }

    // 2. Conditional order transition: APPROVED -> EXECUTING
    const transitioned = await tx.$executeRaw`
      UPDATE "TradeOrder"
      SET status = 'EXECUTING', "updatedAt" = NOW()
      WHERE id = ${req.orderId}::uuid AND status = 'APPROVED'
    `;
    if (transitioned !== 1) {
      throw new OrderAlreadyProcessedError(req.orderId);
    }

    // 3. Compute deterministic settlement amounts
    const settlement = computeTradeSettlement(
      req.side,
      req.quantity,
      req.marketPrice,
      req.config,
    );
    const qty = D(req.quantity);
    const currentCash = D(portfolio.cashBalance);
    const newCash = currentCash.plus(settlement.netCashDelta);

    if (req.side === "BUY" && newCash.lt(ZERO)) {
      throw new InsufficientCashError(
        `Insufficient cash (${currentCash.toFixed(2)}) for BUY needing ${settlement.netCashDelta
          .abs()
          .toFixed(2)}`,
      );
    }

    // 4. Lock & update position
    const lockedPositions = await tx.$queryRaw<LockedPositionRow[]>`
      SELECT id, quantity::text, "avgCostBasis"::text
      FROM "Position"
      WHERE "portfolioId" = ${req.portfolioId}::uuid
        AND "assetId" = ${req.assetId}::uuid
      FOR UPDATE
    `;
    const existingPos = lockedPositions[0];

    if (req.side === "SELL") {
      const availQty = existingPos ? D(existingPos.quantity) : ZERO;
      if (qty.gt(availQty)) {
        throw new InsufficientPositionError(
          `Insufficient position (${availQty.toFixed(6)}) to SELL ${qty.toFixed(6)} of ${req.symbol}`,
        );
      }
      const remainingQty = availQty.minus(qty);
      const nextAvgCost = remainingQty.gt(ZERO)
        ? existingPos!.avgCostBasis
        : "0.0000";

      await tx.position.update({
        where: { id: existingPos!.id },
        data: {
          quantity: remainingQty.toFixed(6),
          avgCostBasis: nextAvgCost,
          marketValue: remainingQty.mul(D(req.marketPrice)).toFixed(2),
        },
      });
    } else {
      // BUY
      if (existingPos) {
        const nextQty = D(existingPos.quantity).plus(qty);
        const nextAvgCost = computeWeightedAvgCostBasis(
          existingPos.quantity,
          existingPos.avgCostBasis,
          qty,
          settlement.executionPrice,
        );
        await tx.position.update({
          where: { id: existingPos.id },
          data: {
            quantity: nextQty.toFixed(6),
            avgCostBasis: nextAvgCost.toFixed(4),
            marketValue: nextQty.mul(D(req.marketPrice)).toFixed(2),
          },
        });
      } else {
        await tx.position.create({
          data: {
            portfolioId: req.portfolioId,
            assetId: req.assetId,
            quantity: qty.toFixed(6),
            avgCostBasis: settlement.executionPrice.toFixed(4),
            marketValue: qty.mul(D(req.marketPrice)).toFixed(2),
            weight: "0.000000",
          },
        });
      }
    }

    // 5. Update portfolio cash & accrued fees
    const newAccruedFees = D(portfolio.accruedFees).plus(settlement.fee);
    await tx.portfolio.update({
      where: { id: req.portfolioId },
      data: {
        cashBalance: newCash.toFixed(2),
        accruedFees: newAccruedFees.toFixed(2),
      },
    });

    // 6. Create TradeFill, Transaction, mark EXECUTED, and log AuditEvent
    const fill = await tx.tradeFill.create({
      data: {
        orderId: req.orderId,
        executedQuantity: qty.toFixed(6),
        executionPrice: settlement.executionPrice.toFixed(4),
        grossNotional: settlement.grossNotional.toFixed(2),
        fee: settlement.fee.toFixed(2),
        slippageCost: settlement.slippageCost.toFixed(2),
        netAmount: settlement.netCashDelta.toFixed(2),
      },
    });

    await tx.transaction.create({
      data: {
        portfolioId: req.portfolioId,
        clientId: req.clientId,
        runId: req.runId,
        periodIndex: req.periodIndex,
        type: req.side,
        amount: settlement.netCashDelta.toFixed(2),
        balanceAfter: newCash.toFixed(2),
        referenceId: fill.id,
      },
    });

    await tx.tradeOrder.update({
      where: { id: req.orderId },
      data: { status: "EXECUTED" },
    });

    await tx.auditEvent.create({
      data: {
        runId: req.runId,
        periodIndex: req.periodIndex,
        clientId: req.clientId,
        actor: "EXECUTION_SIMULATOR",
        action: `EXECUTE_${req.side}`,
        correlationId: req.correlationId,
        decision: "EXECUTED",
        reasonCodes: ["APPROVED"],
        payload: {
          orderId: req.orderId,
          fillId: fill.id,
          symbol: req.symbol,
          quantity: qty.toFixed(6),
          executionPrice: settlement.executionPrice.toFixed(4),
          fee: settlement.fee.toFixed(2),
          cashAfter: newCash.toFixed(2),
        },
      },
    });

    return {
      executed: true,
      orderId: req.orderId,
      fillId: fill.id,
      executionPrice: settlement.executionPrice.toFixed(4),
      grossNotional: settlement.grossNotional.toFixed(2),
      fee: settlement.fee.toFixed(2),
      slippageCost: settlement.slippageCost.toFixed(2),
      netAmount: settlement.netCashDelta.toFixed(2),
      cashAfter: newCash.toFixed(2),
    };
  },
  { timeout: 30000, maxWait: 15000 },
  );
}
