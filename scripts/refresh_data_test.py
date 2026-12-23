"""اختبار حارس التسميات في scripts/refresh_data.py بلا شبكة. الاستعمال: python3 -I scripts/refresh_data_test.py"""
import importlib.util
from pathlib import Path

spec = importlib.util.spec_from_file_location("refresh_data", Path(__file__).with_name("refresh_data.py"))
R = importlib.util.module_from_spec(spec)
spec.loader.exec_module(R)
H = "iso,prop,val,valAr,valEn\r\n"
E = "http://www.wikidata.org/entity/"
T = lambda *rows: (H + "".join(f"AAA,head_of_state,{E}{r}\r\n" for r in rows)).encode("utf-8")
go = lambda old, new: R.stabilize(old, new, "val", ("valAr", "valEn"))

b, n = go(T("Q1,اسم,Name"), T("Q1,اسم,Name is dead"))
assert b == T("Q1,اسم,Name") and len(n) == 1 and "is dead" in n[0], "تسمية مخرّبة للمعرّف نفسه: يبقى الاسم وتُكتب ملاحظة"
b, n = go(T("Q1,اسم,Name"), T("Q1,اسم,"))
assert b == T("Q1,اسم,Name") and len(n) == 1, "تسمية حُذفت: يبقى الاسم"
b, n = go(T("Q1,,Name"), T("Q1,اسم,Name"))
assert b == T("Q1,اسم,Name") and len(n) == 1, "تسمية فارغة تُملأ وتُكتب ملاحظة"
b, n = go(T("Q1,اسم,Name"), T("Q2,آخر,Other"))
assert b == T("Q2,آخر,Other") and not n, "شخص جديد: يؤخذ كما هو، ويُسجَّل تغيّراً لا تسمية"
print("حارس التسميات سليم: 4 حالات")
