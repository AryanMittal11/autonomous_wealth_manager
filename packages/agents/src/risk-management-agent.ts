import type {
  ClientPolicyData,
  PortfolioSnapshot,
  RiskDiagnostics,
} from "@awm/domain";
import { computeRiskDiagnostics } from "@awm/risk-engine";

export class RiskManagementAgent {
  evaluate(portfolio: PortfolioSnapshot, policy: ClientPolicyData): {
    diagnostics: RiskDiagnostics;
    reasoning: string;
  } {
    const diagnostics = computeRiskDiagnostics(portfolio, policy);
    const reasoning =
      diagnostics.warnings.length > 0
        ? `Risk recommendation=${diagnostics.recommendation}; HHI=${diagnostics.hhiConcentration.toFixed(
            3,
          )}; warnings: ${diagnostics.warnings.join(" | ")}`
        : `Risk recommendation=PROCEED; HHI=${diagnostics.hhiConcentration.toFixed(
            3,
          )}, drawdown=${(diagnostics.currentDrawdown * 100).toFixed(2)}%, liquidity=${(
            diagnostics.liquidityRatio * 100
          ).toFixed(2)}%`;

    return { diagnostics, reasoning };
  }
}
