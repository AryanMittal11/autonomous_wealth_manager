import {
  type AssetClass,
  type InvestmentObjective,
  type RiskProfile,
} from "@awm/domain";
import { SeededRandom } from "@awm/shared";

export interface SeedAsset {
  symbol: string;
  name: string;
  assetClass: AssetClass;
  currency: string;
  pricePrecision: number;
  quantityPrecision: number;
  isTradable: boolean;
  initialPrice: string;
  annualizedReturn: string;
  annualizedVolTarget: string;
  equityBeta: string;
  rateBeta: string;
}

export interface SeedClientWithPolicy {
  code: string;
  name: string;
  email: string;
  riskProfile: RiskProfile;
  investmentObjective: InvestmentObjective;
  horizonMonths: number;
  startingCapital: string;
  policy: {
    permittedAssetClasses: AssetClass[];
    restrictedSymbols: string[];
    maxSingleAssetWeight: string;
    maxAssetClassWeight: string;
    maxDrawdownLimit: string;
    liquidityReserveRatio: string;
    rebalanceThreshold: string;
  };
}

export const SYNTHETIC_ASSETS: readonly SeedAsset[] = [
  {
    symbol: "US_EQ_CORE",
    name: "US Broad Market Equity ETF",
    assetClass: "EQUITY",
    currency: "USD",
    pricePrecision: 4,
    quantityPrecision: 6,
    isTradable: true,
    initialPrice: "100.0000",
    annualizedReturn: "0.090000",
    annualizedVolTarget: "0.155000",
    equityBeta: "1.000000",
    rateBeta: "-0.150000",
  },
  {
    symbol: "INTL_EQ",
    name: "International Developed Equity ETF",
    assetClass: "EQUITY",
    currency: "USD",
    pricePrecision: 4,
    quantityPrecision: 6,
    isTradable: true,
    initialPrice: "65.0000",
    annualizedReturn: "0.080000",
    annualizedVolTarget: "0.165000",
    equityBeta: "0.880000",
    rateBeta: "-0.120000",
  },
  {
    symbol: "EM_EQ",
    name: "Emerging Markets Equity ETF",
    assetClass: "EQUITY",
    currency: "USD",
    pricePrecision: 4,
    quantityPrecision: 6,
    isTradable: true,
    initialPrice: "48.0000",
    annualizedReturn: "0.100000",
    annualizedVolTarget: "0.210000",
    equityBeta: "1.150000",
    rateBeta: "-0.180000",
  },
  {
    symbol: "TECH_GROWTH",
    name: "US Technology Growth ETF",
    assetClass: "EQUITY",
    currency: "USD",
    pricePrecision: 4,
    quantityPrecision: 6,
    isTradable: true,
    initialPrice: "145.0000",
    annualizedReturn: "0.120000",
    annualizedVolTarget: "0.240000",
    equityBeta: "1.300000",
    rateBeta: "-0.280000",
  },
  {
    symbol: "US_GOV_BOND",
    name: "US Treasury Bond ETF",
    assetClass: "BOND",
    currency: "USD",
    pricePrecision: 4,
    quantityPrecision: 6,
    isTradable: true,
    initialPrice: "95.0000",
    annualizedReturn: "0.042000",
    annualizedVolTarget: "0.055000",
    equityBeta: "-0.120000",
    rateBeta: "0.850000",
  },
  {
    symbol: "IG_CORP_BOND",
    name: "Investment Grade Corporate Bond ETF",
    assetClass: "BOND",
    currency: "USD",
    pricePrecision: 4,
    quantityPrecision: 6,
    isTradable: true,
    initialPrice: "88.0000",
    annualizedReturn: "0.050000",
    annualizedVolTarget: "0.070000",
    equityBeta: "0.180000",
    rateBeta: "0.700000",
  },
  {
    symbol: "HY_CORP_BOND",
    name: "High Yield Corporate Bond ETF",
    assetClass: "BOND",
    currency: "USD",
    pricePrecision: 4,
    quantityPrecision: 6,
    isTradable: true,
    initialPrice: "76.0000",
    annualizedReturn: "0.068000",
    annualizedVolTarget: "0.105000",
    equityBeta: "0.480000",
    rateBeta: "0.350000",
  },
  {
    symbol: "GOLD_ETF",
    name: "Physical Gold Commodity ETF",
    assetClass: "COMMODITY",
    currency: "USD",
    pricePrecision: 4,
    quantityPrecision: 6,
    isTradable: true,
    initialPrice: "180.0000",
    annualizedReturn: "0.055000",
    annualizedVolTarget: "0.135000",
    equityBeta: "0.050000",
    rateBeta: "0.250000",
  },
  {
    symbol: "REIT_CORE",
    name: "Global Real Estate REIT ETF",
    assetClass: "REAL_ESTATE",
    currency: "USD",
    pricePrecision: 4,
    quantityPrecision: 6,
    isTradable: true,
    initialPrice: "82.0000",
    annualizedReturn: "0.075000",
    annualizedVolTarget: "0.160000",
    equityBeta: "0.680000",
    rateBeta: "0.300000",
  },
  {
    symbol: "MMF_USD",
    name: "USD Money Market Treasury Bill ETF",
    assetClass: "CASH_EQUIV",
    currency: "USD",
    pricePrecision: 4,
    quantityPrecision: 6,
    isTradable: true,
    initialPrice: "100.0000",
    annualizedReturn: "0.036000",
    annualizedVolTarget: "0.005000",
    equityBeta: "0.000000",
    rateBeta: "0.050000",
  },
];

const FIRST_NAMES = [
  "Aarav", "Ananya", "Vikram", "Priya", "Rohan",
  "Meera", "Siddharth", "Kavya", "Arjun", "Nandini",
  "Aditya", "Sneha", "Karan", "Ishita", "Dev",
  "Pooja", "Nikhil", "Rhea", "Rahul", "Divya",
  "Elena", "Marcus", "Sophia", "Liam", "Clara",
];

const LAST_NAMES = [
  "Sharma", "Patel", "Mehta", "Nair", "Iyer",
  "Kapoor", "Verma", "Reddy", "Malhotra", "Bose",
  "Kulkarni", "Joshi", "Desai", "Rao", "Gupta",
  "Chatterjee", "Menon", "Saxena", "Bhatia", "Agarwal",
];

const RISK_PROFILES: readonly RiskProfile[] = [
  "CONSERVATIVE",
  "MODERATE",
  "BALANCED",
  "GROWTH",
  "AGGRESSIVE",
];

function objectiveForProfile(profile: RiskProfile, idx: number): InvestmentObjective {
  switch (profile) {
    case "CONSERVATIVE":
      return idx % 2 === 0 ? "CAPITAL_PRESERVATION" : "INCOME";
    case "MODERATE":
      return idx % 2 === 0 ? "INCOME" : "BALANCED_GROWTH";
    case "BALANCED":
      return "BALANCED_GROWTH";
    case "GROWTH":
      return idx % 2 === 0 ? "BALANCED_GROWTH" : "LONG_TERM_GROWTH";
    case "AGGRESSIVE":
      return "LONG_TERM_GROWTH";
  }
}

function policyForProfile(
  profile: RiskProfile,
  rng: SeededRandom,
): SeedClientWithPolicy["policy"] {
  switch (profile) {
    case "CONSERVATIVE":
      return {
        permittedAssetClasses: ["BOND", "CASH_EQUIV", "EQUITY"],
        restrictedSymbols: ["TECH_GROWTH", "EM_EQ", "HY_CORP_BOND"],
        maxSingleAssetWeight: "0.350000",
        maxAssetClassWeight: "0.650000",
        maxDrawdownLimit: "0.080000",
        liquidityReserveRatio: "0.100000",
        rebalanceThreshold: "0.030000",
      };
    case "MODERATE":
      return {
        permittedAssetClasses: ["EQUITY", "BOND", "COMMODITY", "CASH_EQUIV"],
        restrictedSymbols: rng.next() > 0.5 ? ["TECH_GROWTH", "HY_CORP_BOND"] : ["TECH_GROWTH"],
        maxSingleAssetWeight: "0.300000",
        maxAssetClassWeight: "0.550000",
        maxDrawdownLimit: "0.120000",
        liquidityReserveRatio: "0.070000",
        rebalanceThreshold: "0.030000",
      };
    case "BALANCED":
      return {
        permittedAssetClasses: ["EQUITY", "BOND", "COMMODITY", "REAL_ESTATE", "CASH_EQUIV"],
        restrictedSymbols: rng.next() > 0.7 ? ["HY_CORP_BOND"] : [],
        maxSingleAssetWeight: "0.300000",
        maxAssetClassWeight: "0.600000",
        maxDrawdownLimit: "0.160000",
        liquidityReserveRatio: "0.050000",
        rebalanceThreshold: "0.035000",
      };
    case "GROWTH":
      return {
        permittedAssetClasses: ["EQUITY", "BOND", "COMMODITY", "REAL_ESTATE", "CASH_EQUIV"],
        restrictedSymbols: [],
        maxSingleAssetWeight: "0.350000",
        maxAssetClassWeight: "0.750000",
        maxDrawdownLimit: "0.220000",
        liquidityReserveRatio: "0.040000",
        rebalanceThreshold: "0.040000",
      };
    case "AGGRESSIVE":
      return {
        permittedAssetClasses: ["EQUITY", "BOND", "COMMODITY", "REAL_ESTATE", "CASH_EQUIV"],
        restrictedSymbols: [],
        maxSingleAssetWeight: "0.400000",
        maxAssetClassWeight: "0.850000",
        maxDrawdownLimit: "0.300000",
        liquidityReserveRatio: "0.025000",
        rebalanceThreshold: "0.050000",
      };
  }
}

export function generateSyntheticClients(seed = 20260101): SeedClientWithPolicy[] {
  const rng = new SeededRandom(seed);
  const clients: SeedClientWithPolicy[] = [];

  for (let i = 1; i <= 50; i++) {
    const code = `CLI-${String(i).padStart(3, "0")}`;
    const first = FIRST_NAMES[(i - 1) % FIRST_NAMES.length]!;
    const last = LAST_NAMES[Math.floor((i - 1) / 2) % LAST_NAMES.length]!;
    const name = `${first} ${last}`;
    const email = `${first.toLowerCase()}.${last.toLowerCase()}.${String(i).padStart(3, "0")}@synthetic-client.awm`;
    const riskProfile = RISK_PROFILES[(i - 1) % RISK_PROFILES.length]!;
    const investmentObjective = objectiveForProfile(riskProfile, i);
    const horizonMonths = rng.pick([24, 36, 48, 60, 84, 120]);
    const capitalTier = rng.nextInt(1, 20) * 100_000 + rng.nextInt(0, 1) * 50_000;
    const startingCapital = capitalTier.toFixed(2);

    clients.push({
      code,
      name,
      email,
      riskProfile,
      investmentObjective,
      horizonMonths,
      startingCapital,
      policy: policyForProfile(riskProfile, rng),
    });
  }

  return clients;
}
