"""
Build app/data/reports.json from the REDCap export
"Transfusion Needs in Paediatric Cancer Patients at MTRH".

The export holds three kinds of record:
  Arm 1  patients and their transfusion orders (one row per order)
  Arm 2  Eldoret blood bank (ERBTC) monthly report, six blood products
  Arm 3  MTRH Blood Transfusion Unit monthly report, six blood products

Only totals leave this script. No patient ID, date of birth or single order
is written to the output, and categories with fewer than SMALL patients are
merged into "Other", so the JSON is safe to serve to logged-in staff.

Run from the project folder whenever a new export arrives:
    python tools/build_reports.py "Docs/Patient Transfusion Data Refined 12112026.csv"
"""

import json
import re
import sys
from datetime import datetime
from pathlib import Path
from statistics import median

import pandas as pd


OUT = Path(__file__).resolve().parent.parent / "app" / "data" / "reports.json"
SMALL = 5   # merge patient categories smaller than this

# Order of the six product blocks in both monthly forms (confirmed against the
# printed MTRH form and by UHAI)
PRODUCTS = [
    ("prbc", "Packed red cells"),
    ("platelets", "Platelets"),
    ("apheresis", "Apheresis platelets"),
    ("ffp", "Fresh frozen plasma"),
    ("cryo", "Cryoprecipitate"),
    ("whole", "Whole blood"),
]
MONTHS = ["January", "February", "March", "April", "May", "June", "July",
          "August", "September", "October", "November", "December"]
YEAR = 2026

notes = {"blood_bank": [], "mtrh": [], "patients": []}


def num(v):
    if v is None or (isinstance(v, float) and pd.isna(v)):
        return None
    if isinstance(v, str):
        m = re.search(r"\d+(?:\.\d+)?", v)
        return float(m.group()) if m else None
    return float(v)


def clean(v):
    """JSON-friendly number: int when whole."""
    if v is None:
        return None
    return int(v) if float(v).is_integer() else round(v, 2)


def month_key(name):
    return f"{YEAR}-{MONTHS.index(name.strip()) + 1:02d}"


# ==================================================
# MONTHLY REPORTS (arms 2 and 3)
# ==================================================

def monthly_block(df, month_col, fields, label, note_key):
    """Rows of {month, product, field...} from one monthly-report arm."""
    start = df.columns.get_loc(month_col) + 2           # skip month and "date report completed"
    width = len(fields)
    recs = df[df[month_col].notna()].copy()

    # A month reported twice: keep the last record entered, and say so
    recs["_m"] = recs[month_col].map(month_key)
    dupes = recs[recs.duplicated("_m", keep=False)]
    for m, grp in dupes.groupby("_m"):
        notes[note_key].append(
            f"{label}: {MONTHS[int(m[-2:]) - 1]} was reported {len(grp)} times; the last report entered is used.")
    recs = recs.drop_duplicates("_m", keep="last").sort_values("_m")

    rows = []
    for _, r in recs.iterrows():
        for i, (pkey, _) in enumerate(PRODUCTS):
            cols = df.columns[start + i * width: start + (i + 1) * width]
            row = {"month": r["_m"], "product": pkey}
            row.update({f: num(r[c]) for f, c in zip(fields, cols)})
            rows.append(row)
    return rows


def drop_typos(rows, fields, label, note_key):
    """A value far above every other month for the same product and field is
    almost certainly a typing error (e.g. 18629 for 1862). Leave it out and say so."""
    for f in fields:
        for pkey, plabel in PRODUCTS:
            vals = [r[f] for r in rows if r["product"] == pkey and r[f] is not None]
            if len(vals) < 3:
                continue
            for r in rows:
                v = r[f]
                if r["product"] != pkey or v is None:
                    continue
                others = [x for x in vals if x is not v]
                ref = median(others)
                if ref >= 20 and v > 5 * ref:
                    notes[note_key].append(
                        f"{label}: {plabel.lower()}, {f.replace('_', ' ')}, {MONTHS[int(r['month'][-2:]) - 1]} "
                        f"was reported as {v:,.0f}, about {v / ref:.0f} times the usual {ref:,.0f}. "
                        "It is left out as a likely typing error until it is confirmed.")
                    r[f] = None


def add_deficit(rows, requested, supplied, label, note_key):
    """Deficit = requested − supplied, worked out here; compared with the form's own figure."""
    for r in rows:
        rq, sp, rep = r[requested], r[supplied], r.pop("deficit_reported")
        r["deficit"] = None if rq is None or sp is None else max(rq - sp, 0)
        if r["deficit"] is not None and rep is not None and abs(r["deficit"] - rep) > 0.5:
            plabel = dict(PRODUCTS)[r["product"]]
            notes[note_key].append(
                f"{label}: {plabel.lower()}, {MONTHS[int(r['month'][-2:]) - 1]}: the form's deficit ({rep:,.0f}) "
                f"does not equal requested minus supplied ({r['deficit']:,.0f}); the calculated figure is used.")


# ==================================================
# PATIENT ORDERS (arm 1)
# ==================================================

PRODUCT_COLS = {
    "prbc": "Packed Red Blood Cells", "platelets": "Platelets", "ffp": "Fresh Frozen Plasma",
    "whole": "Whole Blood", "cryo": "Cryoprecipitate",
}


def checked(row, prefix, choice):
    return row.get(f"{prefix} (choice={choice})") == "Checked"


def choices(df, prefix):
    return [c.split("choice=")[1].rstrip(")") for c in df.columns if c.startswith(prefix + " (choice=")]


def counts(series_of_lists, merge_small=False, patients=False):
    tally = {}
    for items in series_of_lists:
        for it in items:
            tally[it] = tally.get(it, 0) + 1
    if merge_small:
        small = {k: v for k, v in tally.items() if v < SMALL and k != "Other"}
        for k in small:
            tally.pop(k)
        if small:
            tally["Other"] = tally.get("Other", 0) + sum(small.values())
    return [{"label": k, "count": v} for k, v in sorted(tally.items(), key=lambda kv: (kv[0] == "Other", -kv[1]))]


def patient_orders(df):
    pts = df[df["Patient ID"].notna()]
    tx = df[df["Repeat Instrument"] == "Transfusion"].copy()

    diag_choices = choices(df, "Cancer Diagnosis")
    diagnoses = pts.apply(lambda r: [c for c in diag_choices if checked(r, "Cancer Diagnosis", c)] or ["Not recorded"], axis=1)

    orders = []
    for _, r in tx.iterrows():
        ordered_products = [k for k, c in PRODUCT_COLS.items() if checked(r, "Product Ordered", c)]
        d_ord = pd.to_datetime(r["Date ordered"], dayfirst=True, errors="coerce")
        unit = r["Amount unit"] if isinstance(r["Amount unit"], str) else None
        orders.append({
            "month": d_ord.strftime("%Y-%m") if not pd.isna(d_ord) else None,
            "product": ordered_products[0] if ordered_products else None,
            "n_products": len(ordered_products),
            "unit": {"Milliliters": "ml", "Units": "units"}.get(unit),
            "ordered": num(r["Amount ordered"]),
            "received": num(r["Amount received"]),
            "days": num(r["Time to receipt (days)"]),
            "within24": checked(r, "Outcome", "Received within 24 hours"),
            "after24": checked(r, "Outcome", "Received after 24 hours"),
            "not_received": checked(r, "Outcome", "Not received"),
            "indications": [c for c in choices(df, "Indication of Transfusion") if checked(r, "Indication of Transfusion", c)],
            "signs": [c for c in choices(df, "Clinical Signs") if checked(r, "Clinical Signs", c)],
            "hb": num(r["Hemoglobin level"]),
            "complication": any(checked(r, "Transfusion Complications", c) for c in choices(df, "Transfusion Complications")),
        })

    multi = sum(1 for o in orders if o["n_products"] > 1)
    if multi:
        notes["patients"].append(f"{multi} order{'s' if multi != 1 else ''} list{'' if multi != 1 else 's'} more than one product; each is counted under the first product ticked.")

    # Usual unit per product: red cells in ml, platelets in units. Orders in another unit cannot be added up.
    usual = {}
    for p in PRODUCT_COLS:
        units = [o["unit"] for o in orders if o["product"] == p and o["unit"]]
        if units:
            usual[p] = max(set(units), key=units.count)
    odd = [o for o in orders if o["product"] in usual and o["unit"] and o["unit"] != usual[o["product"]]]
    if odd:
        notes["patients"].append(
            f"{len(odd)} order{'s were' if len(odd) != 1 else ' was'} entered in a different unit from the rest of their product "
            "(for example platelets in ml); they are counted as orders but left out of the amounts.")

    # Ordered vs received, by product (deficit at the bedside)
    by_product = []
    for pkey, plabel in PRODUCTS:
        po = [o for o in orders if o["product"] == pkey]
        if not po:
            continue
        both = [o for o in po if o["unit"] == usual.get(pkey) and o["ordered"] is not None and o["received"] is not None]
        ordered = sum(o["ordered"] for o in both)
        received = sum(o["received"] for o in both)
        by_product.append({
            "product": pkey, "orders": len(po), "unit": usual.get(pkey),
            "orders_with_amounts": len(both),
            "ordered": clean(ordered), "received": clean(received),
            "deficit": clean(sum(max(o["ordered"] - o["received"], 0) for o in both)),
            "short_orders": sum(1 for o in both if o["received"] < o["ordered"]),
            "within24": sum(1 for o in po if o["within24"]),
            "median_days": clean(median([o["days"] for o in po if o["days"] is not None])) if any(o["days"] is not None for o in po) else None,
        })

    # Month by month: orders per product, and red-cell ml ordered vs received
    months = sorted({o["month"] for o in orders if o["month"]})
    by_month = []
    for m in months:
        mo = [o for o in orders if o["month"] == m]
        row = {"month": m, "orders": len(mo)}
        for pkey, _ in PRODUCTS:
            row[pkey] = sum(1 for o in mo if o["product"] == pkey)
        for pkey in ("prbc", "platelets"):
            both = [o for o in mo if o["product"] == pkey and o["unit"] == usual.get(pkey)
                    and o["ordered"] is not None and o["received"] is not None]
            row[f"{pkey}_ordered"] = clean(sum(o["ordered"] for o in both))
            row[f"{pkey}_received"] = clean(sum(o["received"] for o in both))
            row[f"{pkey}_short"] = clean(sum(max(o["ordered"] - o["received"], 0) for o in both))
        row["median_days"] = clean(median([o["days"] for o in mo if o["days"] is not None])) if any(o["days"] is not None for o in mo) else None
        by_month.append(row)
    small_months = [r["month"] for r in by_month if r["orders"] < SMALL]
    if small_months:
        notes["patients"].append("Months with fewer than 5 orders are shown but are too small to compare: " + ", ".join(small_months) + ".")

    # Waiting time from order to receipt
    days = [o["days"] for o in orders if o["days"] is not None]
    buckets = [("Same day", 0, 0), ("1 day", 1, 1), ("2 days", 2, 2), ("3 days", 3, 3), ("4–7 days", 4, 7), ("8+ days", 8, 10_000)]
    wait = [{"label": l, "count": sum(1 for d in days if lo <= d <= hi)} for l, lo, hi in buckets]

    hbs = sorted(o["hb"] for o in orders if o["hb"] is not None and o["hb"] <= 20)
    return {
        "patients": int(len(pts)),
        "orders": len(orders),
        "first_month": months[0] if months else None,
        "last_month": months[-1] if months else None,
        "sex": counts([[s] for s in pts["Sex"].fillna("Not recorded")]),
        "blood_groups": counts([[f"{g}{'+' if str(rh).startswith('Pos') else '−' if str(rh).startswith('Neg') else ' (Rh not recorded)'}"]
                                for g, rh in zip(pts["Blood Group"].fillna("?"), pts["Rhesus Factor"])], merge_small=True),
        "diagnoses": counts(diagnoses, merge_small=True),
        "indications": counts([o["indications"] for o in orders]),
        "signs": counts([o["signs"] for o in orders]),
        "receipt": {
            "within24": sum(1 for o in orders if o["within24"]),
            "after24": sum(1 for o in orders if o["after24"]),
            "not_received": sum(1 for o in orders if o["not_received"]),
            "median_days": clean(median(days)) if days else None,
            "max_days": clean(max(days)) if days else None,
            "with_days": len(days),
        },
        "wait": wait,
        "hb_median": clean(median(hbs)) if hbs else None,
        "complications": sum(1 for o in orders if o["complication"]),
        "by_product": by_product,
        "by_month": by_month,
    }


# ==================================================
# MAIN
# ==================================================

def main(path):
    df = pd.read_csv(path, encoding_errors="replace")

    bb = monthly_block(df, "Reporting month",
                       ["voluntary", "replacement", "requested", "supplied", "deficit_reported", "discarded"],
                       "Blood bank report", "blood_bank")
    drop_typos(bb, ["voluntary", "replacement", "requested", "supplied"], "Blood bank report", "blood_bank")
    add_deficit(bb, "requested", "supplied", "Blood bank report", "blood_bank")

    mtrh_month_col = next(c for c in df.columns if c.startswith("Reporting month") and c != "Reporting month")
    mt = monthly_block(df, mtrh_month_col, ["requested", "supplied", "deficit_reported", "discarded"],
                       "MTRH report", "mtrh")
    drop_typos(mt, ["requested", "supplied"], "MTRH report", "mtrh")
    add_deficit(mt, "requested", "supplied", "MTRH report", "mtrh")

    out = {
        "built": datetime.now().strftime("%Y-%m-%d"),
        "source": Path(path).name,
        "products": [{"key": k, "label": l} for k, l in PRODUCTS],
        "blood_bank": {
            "title": "Eldoret Regional Blood Transfusion Centre (ERBTC), monthly report",
            "rows": [{k: clean(v) if isinstance(v, float) else v for k, v in r.items()} for r in bb],
            "notes": notes["blood_bank"],
        },
        "mtrh": {
            "title": "Moi Teaching and Referral Hospital (MTRH) Blood Transfusion Unit, monthly report",
            "rows": [{k: clean(v) if isinstance(v, float) else v for k, v in r.items()} for r in mt],
            "notes": notes["mtrh"],
        },
        "patients": None,
    }
    out["patients"] = patient_orders(df)
    out["patients"]["title"] = "Paediatric cancer patients at MTRH, transfusion orders"
    out["patients"]["notes"] = notes["patients"]

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, indent=1, ensure_ascii=False), encoding="utf-8")
    print(f"Wrote {OUT}")
    for k, v in notes.items():
        for n in v:
            print(f"  [{k}] {n}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
