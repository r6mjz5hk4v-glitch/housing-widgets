# List every sheet, its size, and its first header-ish rows for each HOAM file.
import sys, openpyxl
for path in sys.argv[1:]:
    print("\n### " + path.split("/")[-1])
    try:
        wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    except Exception as e:
        print("could not open:", e); continue
    for ws in wb.worksheets:
        print("- sheet **%s** (%s rows x %s cols)" % (ws.title, ws.max_row, ws.max_column))
        shown = 0
        for row in ws.iter_rows(max_row=8, values_only=True):
            vals = [str(v)[:60] for v in row[:60] if v not in (None, "")]
            if vals:
                print("    " + " | ".join(vals)); shown += 1
            if shown >= 4: break
