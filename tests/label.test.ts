import { describe, expect, it } from "vitest";
import {
  SCAN_FAILED_TEXT,
  SCAN_LOADING_TEXT,
  SCAN_RETRY_TEXT,
  KCAL_PER_GRAM_FIBER,
  labelAgrees,
  labelCarbs,
  labelComplete,
  labelFound,
  labelScore,
  labelReadText,
  readNutritionLabel,
} from "../src/macros";
import mainSource from "../src/main.ts?raw";

/*
 * The first four fixtures are real Tesseract.js 7.0.0 output (eng 4.0.0_best_int, LSTM)
 * for the public-domain FDA sample labels on Wikimedia Commons, kept verbatim with their
 * misreads: "Og" for 0g, "(559)" for (55g), and the 2006 footnote table that repeats
 * "Total Fat" and "Total Carbohydrate" with daily-limit numbers.
 */
const FDA_2006 =
  "Nutrition Facts\nServing Size 2/3 cup (559)\nServings Per Container About 8\n|\nAmount Per Serving\nCalories 230 Calories from Fat 40\nEE\n% Daily Value*\nTotal Fat 8g 12%\nSaturated Fat 1g 5%\nTrans Fat Og\nCholesterol Omg 0%\nSodium 160mg 7%\nTotal Carbohydrate 37g 12%\nDietary Fiber 4g 16%\nSugars 1g\nProtein 3g\n|\nVitamin A 10%\nVitamin C 8%\nCalcium 20%\nIron 45%\n* Percent Daily Values are based on a 2,000 calorie diet.\nYour daily value may be higher or lower depending on\nyour calorie needs.\nCalories: 2,000 2,500\nTotal Fat Less than 65g 80g\nSat Fat Less than 20g 25g\nCholesterol Less than 300mg 300mg\nSodium Lessthan 2,400mg  2,400mg\nTotal Carbohydrate 300g 375g\nDietary Fiber 25g 30g\n";

const FDA_2014 =
  "- -.\nNutrition Facts\n8 servings per container\nServing size 2/3 cup (55g)\n|\nAmount per 2/3 cup\nCalories 230\nEE\n% DV*\n\n12% | Total Fat 8g\n5% Saturated Fat 1g\nTrans Fat Og\n0% | Cholesterol Omg\n7% | Sodium 160mg\n12% | Total Carbs 37g\n14% Dietary Fiber 4g\nSugars 1g\nAdded Sugars 0g\nProtein 3g\n10% | Vitamin D 2mcg\n20% | Calcium 260mg\n45% | Iron 8mg\n5% | Potassium 235mg\n* Footnote on Daily Values (DV) and calories\nreference to be inserted here.\n";

const FDA_2016 =
  "Nutrition Facts\n8 servings per container\nServing size 2/3 cup (559)\n|\nAmount per serving\nCalories 230\nEE\n% Daily Value*\nTotal Fat 8g 10%\nSaturated Fat 1g 5%\nTrans Fat Og\nCholesterol Omg 0%\nSodium 160mg 7%\nTotal Carbohydrate 37g 13%\nDietary Fiber 4g 14%\nTotal Sugars 12g\nIncludes 10g Added Sugars 20%\nProtein 3g\n|\nVitamin D 2mcg 10%\nCalcium 260mg 20%\nIron 8mg 45%\nPotassium 235mg 6%\nEE\n* The % Daily Value (DV) tells you how much a nutrient in\na serving of food contributes to a daily diet. 2,000 calories\na day is used for general nutrition advice.\n";

const OLD_1991 =
  "NUTRITION INFORMATION\nSERVING SIZE: 1 0Z.\n(28.4 g, ABOUT 1 CUP)\nSERVINGS PER PACKAGE: 12\nWITH % CUP\nVITAMINS A & D\nCEREAL SKIM MILK\nCALORIES...........ccoeneee 100 140%\nPROTEIN, g.....ooovvunnnnnn 2 6\nCARBOHYDRATE, g....... 24 30\nSATURATED, g............ 0\nPOTASSIUM, mg ........... 35 240\nPERCENTAGE OF U.S. RECOMMENDED\nDAILY ALLOWANCES (U.S. RDA)\nPROTEIN... 4 15\n*2% MILK SUPPLIES AN ADDITIONAL 20 CALORIES, 2 g\nFAT, AND 10 mg CHOLESTEROL.\n";

describe("readNutritionLabel on real OCR output", () => {
  it("reads the 2006 label and ignores its footnote table", () => {
    expect(readNutritionLabel(FDA_2006)).toEqual({ protein: 3, carbs: 37, fat: 8, fiber: 4, calories: 230 });
  });

  it("reads the 2014 label, where %DV comes before the nutrient", () => {
    expect(readNutritionLabel(FDA_2014)).toEqual({ protein: 3, carbs: 37, fat: 8, fiber: 4, calories: 230 });
  });

  it("reads the 2016 label", () => {
    expect(readNutritionLabel(FDA_2016)).toEqual({ protein: 3, carbs: 37, fat: 8, fiber: 4, calories: 230 });
  });

  it("reads a unitless 1991 label with dot leaders, and leaves the lost fat line null", () => {
    expect(readNutritionLabel(OLD_1991)).toEqual({ protein: 2, carbs: 24, fat: null, fiber: null, calories: 100 });
  });
});

describe("readNutritionLabel line rules", () => {
  it("takes the per-serving column on a dual-column label", () => {
    const text = "Calories 140 280\nTotal Fat 2g 3% 4g 5%\nTotal Carbohydrate 26g 9% 52g 19%\nProtein 5g 10g";
    expect(readNutritionLabel(text)).toEqual({ protein: 5, carbs: 26, fat: 2, fiber: null, calories: 140 });
  });

  it("never reads Saturated, Trans or 'Calories from' Fat as the fat total", () => {
    const text = "Calories from Fat 40\nSaturated Fat 1g\nTrans Fat 0g\nProtein 3g";
    expect(readNutritionLabel(text).fat).toBeNull();
  });

  it("reads a plain 'Fat' line, as on EU and Canadian labels", () => {
    const text = "Energy 1046 kJ / 250 kcal\nFat 8.5 g\nof which saturates 1 g\nCarbohydrate 37 g\nProtein 3,5 g";
    expect(readNutritionLabel(text)).toEqual({ protein: 3.5, carbs: 37, fat: 8.5, fiber: null, calories: 250 });
  });

  it("prefers the total carbohydrate line over a net carbs line", () => {
    const text = "Net Carbs 4g\nTotal Carbohydrate 12g\nProtein 9g";
    expect(readNutritionLabel(text).carbs).toBe(12);
    expect(readNutritionLabel("Net Carbs 4g\nProtein 9g").carbs).toBeNull();
  });

  it("reads 'Total' with its l misread, as Tesseract did on a photo turned 10 degrees", () => {
    const text = "Tota) Fat 8g 109;\nSaturatey Fat 1g 5%\nTrans Fat Og\nSodium, 1 60mg 7%\nTota) Carbohydrate 37g 139,\nProtein, 3g";
    expect(readNutritionLabel(text)).toMatchObject({ protein: 3, carbs: 37, fat: 8 });
  });

  it("reads a calorie line whose last letters were misread", () => {
    expect(readNutritionLabel("Calorie, 230").calories).toBe(230);
    expect(readNutritionLabel("Calorjes 230 Calories from Fat 40").calories).toBe(230);
    expect(readNutritionLabel("Calories from Fat 40").calories).toBeNull();
  });

  it("accepts 'Total Carb.' and 'Total Carbs'", () => {
    expect(readNutritionLabel("Total Carb. 22g").carbs).toBe(22);
    expect(readNutritionLabel("Total Carbs 22 g").carbs).toBe(22);
  });

  it("reads O and l misread as digits before a unit", () => {
    expect(readNutritionLabel("Total Fat Og\nProtein lg\nTotal Carbohydrate (Og)").fat).toBe(0);
    expect(readNutritionLabel("Protein lg").protein).toBe(1);
  });

  it("reads '<1g' as half a gram", () => {
    expect(readNutritionLabel("Protein <1g").protein).toBe(0.5);
    expect(readNutritionLabel("Protein less than 1g").protein).toBe(1);
  });

  it("skips mg, mcg and % figures on the same line", () => {
    expect(readNutritionLabel("Protein 2mcg 10% 7g").protein).toBe(7);
  });

  it("does not read a thousands separator as a decimal", () => {
    expect(readNutritionLabel("Protein 1,500g").protein).toBeNull();
  });

  it("drops a value over the per-field ceiling instead of clamping it", () => {
    expect(readNutritionLabel("Total Fat 5000g").fat).toBeNull();
  });

  it("gives all nulls for text with nothing recognisable, and never throws", () => {
    const none = { protein: null, carbs: null, fat: null, fiber: null, calories: null };
    expect(readNutritionLabel("")).toEqual(none);
    expect(readNutritionLabel("9 o% Ape al\ny. PS yo, eX ot\n| Eres Ap QO")).toEqual(none);
  });
});

describe("readNutritionLabel and a 'g' misread as 9", () => {
  it("uses the calorie line to decide that 'Protein 39' was 3g", () => {
    const text = "Calories 230\nTotal Fat 8g\nTotal Carbohydrate 37g\nProtein 39";
    expect(readNutritionLabel(text)).toMatchObject({ protein: 3, carbs: 37, fat: 8 });
  });

  it("keeps a real 39 when the calorie line says it is real", () => {
    const text = "Calories 230\nTotal Fat 2g\nTotal Carbohydrate 0g\nProtein 39";
    expect(readNutritionLabel(text).protein).toBe(39);
  });

  it("without calories, drops the 9 only when the label's other numbers have a g", () => {
    expect(readNutritionLabel("Total Fat 8g\nProtein 29").protein).toBe(2);
    expect(readNutritionLabel("PROTEIN, g ..... 29").protein).toBe(29);
  });

  it("without calories or units, drops the 9 from a reading of 100 g or more", () => {
    // Real Tesseract output for a hand-held photo turned 12 degrees: "28g" and "47g".
    const text = "Total Fat 289 Ape Sodium ANY\nhy Ce Lo Oc 049% Total Carbohydrate 479";
    expect(readNutritionLabel(text)).toMatchObject({ fat: 28, carbs: 47 });
    expect(readNutritionLabel("PROTEIN, g ..... 49").protein).toBe(49);
  });

  it("leaves a number with an explicit g alone", () => {
    expect(readNutritionLabel("Calories 100\nProtein 29g").protein).toBe(29);
  });
});

describe("label status text", () => {
  it("lists what was filled and compares with the label's calories", () => {
    expect(labelReadText({ protein: 3, carbs: 37, fat: 8, fiber: null, calories: 230 })).toBe(
      "Filled in 3 g protein, 37 g carbs, 8 g fat. Check them against the label, add a name, then save. Label says 230 kcal; these make 232.",
    );
  });

  it("says which numbers to type in by hand", () => {
    const text = labelReadText({ protein: 2, carbs: 24, fat: null, fiber: null, calories: 100 });
    expect(text).toContain("Filled in 2 g protein, 24 g carbs.");
    expect(text).toContain("Could not read fat; type it in.");
    expect(text).not.toContain("kcal");
  });

  it("explains how to retake the photo when nothing was found", () => {
    expect(labelReadText({ protein: null, carbs: null, fat: null, fiber: null, calories: 230 })).toMatch(/^Could not find protein, carbs or fat/);
  });

  it("counts how many macros a reading found", () => {
    expect(labelFound({ protein: 0, carbs: null, fat: 8, fiber: null, calories: 230 })).toBe(2);
    expect(labelFound({ protein: null, carbs: null, fat: null, fiber: null, calories: 230 })).toBe(0);
  });

  it("checks a full reading against the calorie line", () => {
    const good = { protein: 3, carbs: 37, fat: 8, fiber: null, calories: 230 };
    // Real misread from the FDA label photographed at 10 degrees: "8g" came back as 87.
    const misread = { ...good, fat: 87 };
    expect(labelAgrees(good)).toBe(true);
    expect(labelAgrees(misread)).toBe(false);
    expect(labelAgrees({ ...good, calories: null })).toBe(false);
    expect(labelReadText(misread)).toContain("Label says 230 kcal but these make 943, so a number is probably misread.");
  });

  it("ranks readings so a calorie-consistent one wins, and stops only when complete", () => {
    const good = { protein: 3, carbs: 37, fat: 8, fiber: null, calories: 230 };
    const misread = { ...good, fat: 87 };
    const partial = { ...good, fat: null };
    expect(labelScore(good)).toBeGreaterThan(labelScore(misread));
    expect(labelScore(misread)).toBeGreaterThan(labelScore(partial));
    expect(labelComplete(good)).toBe(true);
    expect(labelComplete(misread)).toBe(false);
    expect(labelComplete(partial)).toBe(false);
    expect(labelComplete({ ...good, calories: null })).toBe(true);
  });

  it("has loading and failure text that is words, not a spinner", () => {
    expect(SCAN_LOADING_TEXT).toBe("Reading the label…");
    expect(SCAN_RETRY_TEXT.startsWith(SCAN_LOADING_TEXT.slice(0, -1))).toBe(true);
    expect(SCAN_FAILED_TEXT).toContain("offline");
  });
});

describe("fibre on a scanned label", () => {
  it("takes half the fibre off a US label's total carbohydrate", () => {
    const r = readNutritionLabel(FDA_2006);
    expect(r.fiber).toBe(4);
    expect(labelCarbs(r)).toBe(35);
    expect(labelCarbs(readNutritionLabel(FDA_2014))).toBe(35);
    expect(labelCarbs(readNutritionLabel(FDA_2016))).toBe(35);
    expect(KCAL_PER_GRAM_FIBER).toBe(2);
  });

  it("shows the working and the calories that will be saved", () => {
    expect(labelReadText(readNutritionLabel(FDA_2006))).toBe(
      "Filled in 3 g protein, 35 g carbs (37 g, less half of 4 g fiber), 8 g fat. Check them against the label, add a name, then save. Label says 230 kcal; these make 224, counting fiber at 2 kcal/g.",
    );
  });

  it("still checks against the label's calories using its total carbs", () => {
    // 6·4 + 45·4 + 2·9 = 222 with total carbs; 192 once 15 g fibre counts 2 kcal/g.
    const r = readNutritionLabel("Calories 200\nTotal Fat 2g\nTotal Carbohydrate 45g\nDietary Fiber 15g\nProtein 6g");
    expect(r).toEqual({ protein: 6, carbs: 45, fat: 2, fiber: 15, calories: 200 });
    expect(labelAgrees(r)).toBe(true);
    expect(labelCarbs(r)).toBe(37.5);
    expect(labelReadText(r)).toContain("Label says 200 kcal; these make 192, counting fiber at 2 kcal/g.");
  });

  it("takes nothing off UK, EU or Australian labels, whose carbs already leave fibre out", () => {
    const eu = readNutritionLabel("Energy 1046 kJ / 250 kcal\nFat 8.5 g\nCarbohydrate 37 g\nof which sugars 1 g\nFibre 4 g\nProtein 3.5 g");
    const au = readNutritionLabel("Protein 3.5 g\nFat, total 8.5 g\nCarbohydrate 37 g\n- sugars 1 g\nDietary fibre 4 g");
    const auTotal = readNutritionLabel("Fat, total 8.5 g\nCarbohydrate, total 37 g\nDietary fibre 4 g\nProtein 3.5 g");
    for (const r of [eu, au, auTotal]) {
      expect(r.fiber).toBeNull();
      expect(labelCarbs(r)).toBe(37);
      expect(labelReadText(r)).not.toContain("fiber");
    }
  });

  it("takes half the fibre off a bilingual Canadian label, whose carbs include it", () => {
    const r = readNutritionLabel("Fat / Lipides 8 g\nCarbohydrate / Glucides 37 g\nFibre / Fibres 4 g\nProtein / Protéines 3 g");
    expect(r.fiber).toBe(4);
    expect(labelCarbs(r)).toBe(35);
  });

  it("leaves carbs alone when the fibre line was not read or is zero", () => {
    const noFiber = readNutritionLabel(FDA_2006.replace("Dietary Fiber 4g 16%\n", ""));
    expect(noFiber.fiber).toBeNull();
    expect(labelCarbs(noFiber)).toBe(37);
    const zero = readNutritionLabel("Total Carbohydrate 12g\nDietary Fiber Og\nProtein 1g");
    expect(zero.fiber).toBe(0);
    expect(labelCarbs(zero)).toBe(12);
    expect(labelReadText(zero)).toContain("12 g carbs.");
    expect(labelReadText(zero)).not.toContain("fiber");
  });

  it("reads the dietary fibre total, not a soluble or insoluble sub-line", () => {
    expect(readNutritionLabel("Total Carbohydrate 20g\nDietary Fiber 6g\nSoluble Fiber 2g").fiber).toBe(6);
    expect(readNutritionLabel("Total Carbohydrate 20g\nSoluble Fiber 2g\nInsoluble Fiber 4g").fiber).toBeNull();
  });

  it("drops a 'g' misread as 9, and never takes off more fibre than there are carbs", () => {
    expect(readNutritionLabel("Total Carbohydrate 37g\nDietary Fiber 49").fiber).toBe(4);
    expect(readNutritionLabel("Total Carbohydrate 5g\nDietary Fiber 12g").fiber).toBeNull();
    expect(readNutritionLabel("Dietary Fiber 4g\nProtein 3g").fiber).toBeNull();
    expect(labelCarbs({ protein: null, carbs: 10, fat: null, fiber: 10, calories: null })).toBe(5);
    expect(labelCarbs({ protein: null, carbs: null, fat: null, fiber: 4, calories: null })).toBeNull();
  });

  it("reads '<1g' fibre as half a gram", () => {
    const r = readNutritionLabel("Total Carbohydrate 37g\nDietary Fiber <1g");
    expect(r.fiber).toBe(0.5);
    expect(labelCarbs(r)).toBe(36.8);
  });

  it("fills the form's carbs field from labelCarbs, not the raw total", () => {
    expect(mainSource).toContain('key === "carbs" ? labelCarbs(reading) : reading[key]');
  });
});
