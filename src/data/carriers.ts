export interface Carrier {
  id: string;
  name: string;
}

export const carriers: Carrier[] = [
  { id: "american-family", name: "American Family" },
  { id: "amtrust", name: "AmTrust" },
  { id: "central-insurance", name: "Central Insurance" },
  { id: "chubb", name: "Chubb" },
  { id: "cna", name: "CNA" },
  { id: "contractor-s-alliance-network-llc", name: "Contractor's Alliance Network, LLC" },
  { id: "crawford-thehartford-claims", name: "Crawford - TheHartford Claims" },
  { id: "cse-insurance-group", name: "CSE Insurance Group" },
  { id: "deskimate", name: "Deskimate" },
  { id: "erie", name: "Erie" },
  { id: "esurance", name: "Esurance" },
  { id: "farmers", name: "Farmers" },
  { id: "grange", name: "Grange" },
  { id: "germania-insurance", name: "Germania Insurance" },
  { id: "hallmark-financial-service", name: "Hallmark Financial Service" },
  { id: "hanover-insurance", name: "Hanover Insurance" },
  { id: "hippo", name: "Hippo" },
  { id: "liberty-mutual", name: "Liberty Mutual" },
  { id: "mercury-insurance", name: "Mercury Insurance" },
  { id: "nationwide", name: "Nationwide" },
  { id: "openly-inc", name: "Openly, Inc." },
  { id: "progressive", name: "Progressive" },
  { id: "pure-insurance", name: "Pure Insurance" },
  { id: "sedgwick", name: "Sedgwick" },
  { id: "sedgwick-mrs", name: "Sedgwick - MRS" },
  { id: "state-farm", name: "State Farm" },
  { id: "the-cincinnati-insurance", name: "The Cincinnati Insurance" },
  { id: "the-philadelphia-contributionship", name: "The Philadelphia Contributionship" },
  { id: "travelers", name: "Travelers" },
  { id: "united-fire-group", name: "United Fire Group" },
  { id: "usaa", name: "USAA" },
  { id: "all-other-carriers", name: "ALL OTHER CARRIERS" }
];

export type BillableStatus = boolean | string;

export interface CarrierBillables {
  "ITEL Physical Sample": BillableStatus;
  "Fence": BillableStatus;
  "Interior Room (1\u20133)": BillableStatus;
  "Extra Interior Room (>3)": BillableStatus;
  "Interior 360": BillableStatus;
  "Steep Assist": BillableStatus;
  "Additional Building": BillableStatus;
  "Install Tarp": BillableStatus;
  "Reset Tarp": BillableStatus;
  "Replace Tarp": BillableStatus;
  "Trip Charge": BillableStatus;
}

export const carrierBillables: Record<string, CarrierBillables> = {
  "american-family": { "ITEL Physical Sample": true, "Fence": false, "Interior Room (1\u20133)": true, "Extra Interior Room (>3)": true, "Interior 360": true, "Steep Assist": false, "Additional Building": "No SQ Req", "Install Tarp": true, "Reset Tarp": true, "Replace Tarp": true, "Trip Charge": true },
  "amtrust": { "ITEL Physical Sample": true, "Fence": false, "Interior Room (1\u20133)": true, "Extra Interior Room (>3)": true, "Interior 360": false, "Steep Assist": true, "Additional Building": true, "Install Tarp": false, "Reset Tarp": true, "Replace Tarp": true, "Trip Charge": true },
  "central-insurance": { "ITEL Physical Sample": true, "Fence": true, "Interior Room (1\u20133)": true, "Extra Interior Room (>3)": true, "Interior 360": true, "Steep Assist": true, "Additional Building": true, "Install Tarp": true, "Reset Tarp": true, "Replace Tarp": true, "Trip Charge": true },
  "chubb": { "ITEL Physical Sample": false, "Fence": true, "Interior Room (1\u20133)": true, "Extra Interior Room (>3)": true, "Interior 360": false, "Steep Assist": true, "Additional Building": true, "Install Tarp": true, "Reset Tarp": true, "Replace Tarp": true, "Trip Charge": true },
  "cna": { "ITEL Physical Sample": true, "Fence": true, "Interior Room (1\u20133)": true, "Extra Interior Room (>3)": true, "Interior 360": true, "Steep Assist": true, "Additional Building": true, "Install Tarp": true, "Reset Tarp": true, "Replace Tarp": true, "Trip Charge": true },
  "contractor-s-alliance-network-llc": { "ITEL Physical Sample": true, "Fence": true, "Interior Room (1\u20133)": true, "Extra Interior Room (>3)": true, "Interior 360": false, "Steep Assist": true, "Additional Building": true, "Install Tarp": false, "Reset Tarp": true, "Replace Tarp": true, "Trip Charge": true },
  "crawford-thehartford-claims": { "ITEL Physical Sample": true, "Fence": true, "Interior Room (1\u20133)": true, "Extra Interior Room (>3)": true, "Interior 360": true, "Steep Assist": true, "Additional Building": "No SQ Req", "Install Tarp": true, "Reset Tarp": true, "Replace Tarp": true, "Trip Charge": true },
  "cse-insurance-group": { "ITEL Physical Sample": true, "Fence": true, "Interior Room (1\u20133)": true, "Extra Interior Room (>3)": true, "Interior 360": true, "Steep Assist": true, "Additional Building": true, "Install Tarp": true, "Reset Tarp": true, "Replace Tarp": true, "Trip Charge": true },
  "deskimate": { "ITEL Physical Sample": true, "Fence": true, "Interior Room (1\u20133)": true, "Extra Interior Room (>3)": true, "Interior 360": false, "Steep Assist": true, "Additional Building": true, "Install Tarp": false, "Reset Tarp": true, "Replace Tarp": true, "Trip Charge": true },
  "erie": { "ITEL Physical Sample": true, "Fence": false, "Interior Room (1\u20133)": true, "Extra Interior Room (>3)": true, "Interior 360": false, "Steep Assist": true, "Additional Building": true, "Install Tarp": true, "Reset Tarp": true, "Replace Tarp": true, "Trip Charge": true },
  "esurance": { "ITEL Physical Sample": true, "Fence": false, "Interior Room (1\u20133)": true, "Extra Interior Room (>3)": true, "Interior 360": false, "Steep Assist": true, "Additional Building": true, "Install Tarp": true, "Reset Tarp": true, "Replace Tarp": true, "Trip Charge": true },
  "farmers": { "ITEL Physical Sample": true, "Fence": true, "Interior Room (1\u20133)": true, "Extra Interior Room (>3)": true, "Interior 360": true, "Steep Assist": true, "Additional Building": true, "Install Tarp": true, "Reset Tarp": true, "Replace Tarp": true, "Trip Charge": true },
  "grange": { "ITEL Physical Sample": true, "Fence": true, "Interior Room (1\u20133)": true, "Extra Interior Room (>3)": true, "Interior 360": false, "Steep Assist": true, "Additional Building": true, "Install Tarp": true, "Reset Tarp": true, "Replace Tarp": true, "Trip Charge": true },
  "germania-insurance": { "ITEL Physical Sample": true, "Fence": true, "Interior Room (1\u20133)": true, "Extra Interior Room (>3)": true, "Interior 360": true, "Steep Assist": true, "Additional Building": true, "Install Tarp": true, "Reset Tarp": true, "Replace Tarp": true, "Trip Charge": true },
  "hallmark-financial-service": { "ITEL Physical Sample": true, "Fence": true, "Interior Room (1\u20133)": true, "Extra Interior Room (>3)": true, "Interior 360": false, "Steep Assist": true, "Additional Building": true, "Install Tarp": false, "Reset Tarp": true, "Replace Tarp": true, "Trip Charge": true },
  "hanover-insurance": { "ITEL Physical Sample": true, "Fence": true, "Interior Room (1\u20133)": true, "Extra Interior Room (>3)": true, "Interior 360": false, "Steep Assist": true, "Additional Building": true, "Install Tarp": true, "Reset Tarp": true, "Replace Tarp": true, "Trip Charge": true },
  "hippo": { "ITEL Physical Sample": true, "Fence": true, "Interior Room (1\u20133)": true, "Extra Interior Room (>3)": true, "Interior 360": false, "Steep Assist": true, "Additional Building": true, "Install Tarp": true, "Reset Tarp": true, "Replace Tarp": true, "Trip Charge": true },
  "liberty-mutual": { "ITEL Physical Sample": true, "Fence": true, "Interior Room (1\u20133)": true, "Extra Interior Room (>3)": true, "Interior 360": false, "Steep Assist": false, "Additional Building": "5 SQs", "Install Tarp": true, "Reset Tarp": true, "Replace Tarp": true, "Trip Charge": true },
  "mercury-insurance": { "ITEL Physical Sample": true, "Fence": true, "Interior Room (1\u20133)": true, "Extra Interior Room (>3)": true, "Interior 360": false, "Steep Assist": true, "Additional Building": true, "Install Tarp": true, "Reset Tarp": true, "Replace Tarp": true, "Trip Charge": true },
  "nationwide": { "ITEL Physical Sample": true, "Fence": false, "Interior Room (1\u20133)": false, "Extra Interior Room (>3)": false, "Interior 360": true, "Steep Assist": "GOAT 10/12 or greater — Rope & Harness 12/12 or greater", "Additional Building": "4 SQs", "Install Tarp": "Up to 1500 sqft — over 1500 needs adjuster approval regarding billing.", "Reset Tarp": "Up to 1500 sqft — over 1500 needs adjuster approval regarding billing.", "Replace Tarp": "Up to 1500 sqft — over 1500 needs adjuster approval regarding billing.", "Trip Charge": false },
  "openly-inc": { "ITEL Physical Sample": true, "Fence": true, "Interior Room (1\u20133)": true, "Extra Interior Room (>3)": true, "Interior 360": false, "Steep Assist": true, "Additional Building": true, "Install Tarp": true, "Reset Tarp": true, "Replace Tarp": true, "Trip Charge": true },
  "progressive": { "ITEL Physical Sample": true, "Fence": true, "Interior Room (1\u20133)": true, "Extra Interior Room (>3)": true, "Interior 360": false, "Steep Assist": true, "Additional Building": true, "Install Tarp": true, "Reset Tarp": true, "Replace Tarp": true, "Trip Charge": true },
  "pure-insurance": { "ITEL Physical Sample": true, "Fence": true, "Interior Room (1\u20133)": true, "Extra Interior Room (>3)": true, "Interior 360": false, "Steep Assist": true, "Additional Building": true, "Install Tarp": true, "Reset Tarp": true, "Replace Tarp": true, "Trip Charge": true },
  "sedgwick": { "ITEL Physical Sample": true, "Fence": true, "Interior Room (1\u20133)": true, "Extra Interior Room (>3)": true, "Interior 360": false, "Steep Assist": true, "Additional Building": true, "Install Tarp": true, "Reset Tarp": true, "Replace Tarp": true, "Trip Charge": true },
  "sedgwick-mrs": { "ITEL Physical Sample": false, "Fence": false, "Interior Room (1\u20133)": false, "Extra Interior Room (>3)": false, "Interior 360": false, "Steep Assist": false, "Additional Building": false, "Install Tarp": true, "Reset Tarp": false, "Replace Tarp": false, "Trip Charge": true },
  "state-farm": { "ITEL Physical Sample": false, "Fence": false, "Interior Room (1\u20133)": false, "Extra Interior Room (>3)": false, "Interior 360": false, "Steep Assist": true, "Additional Building": true, "Install Tarp": false, "Reset Tarp": true, "Replace Tarp": true, "Trip Charge": true },
  "the-cincinnati-insurance": { "ITEL Physical Sample": false, "Fence": true, "Interior Room (1\u20133)": true, "Extra Interior Room (>3)": true, "Interior 360": false, "Steep Assist": true, "Additional Building": true, "Install Tarp": true, "Reset Tarp": true, "Replace Tarp": true, "Trip Charge": true },
  "the-philadelphia-contributionship": { "ITEL Physical Sample": true, "Fence": true, "Interior Room (1\u20133)": true, "Extra Interior Room (>3)": true, "Interior 360": false, "Steep Assist": true, "Additional Building": true, "Install Tarp": true, "Reset Tarp": true, "Replace Tarp": true, "Trip Charge": true },
  "travelers": { "ITEL Physical Sample": true, "Fence": true, "Interior Room (1\u20133)": true, "Extra Interior Room (>3)": true, "Interior 360": false, "Steep Assist": true, "Additional Building": true, "Install Tarp": true, "Reset Tarp": true, "Replace Tarp": "Y but only pays base fee regardless of size", "Trip Charge": true },
  "united-fire-group": { "ITEL Physical Sample": true, "Fence": true, "Interior Room (1\u20133)": true, "Extra Interior Room (>3)": true, "Interior 360": false, "Steep Assist": true, "Additional Building": true, "Install Tarp": true, "Reset Tarp": true, "Replace Tarp": true, "Trip Charge": true },
  "usaa": { "ITEL Physical Sample": true, "Fence": false, "Interior Room (1\u20133)": false, "Extra Interior Room (>3)": true, "Interior 360": false, "Steep Assist": true, "Additional Building": "10 SQ Req", "Install Tarp": false, "Reset Tarp": true, "Replace Tarp": true, "Trip Charge": "Y ($40)" },
  "all-other-carriers": { "ITEL Physical Sample": true, "Fence": true, "Interior Room (1\u20133)": true, "Extra Interior Room (>3)": true, "Interior 360": false, "Steep Assist": true, "Additional Building": true, "Install Tarp": true, "Reset Tarp": true, "Replace Tarp": true, "Trip Charge": true }
};
