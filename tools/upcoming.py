"""List the verse of the day for the next N days (same formula as app.js).

Usage: python3 tools/upcoming.py [days=30] [start=YYYY-MM-DD]
Prints: date  global_number  surah:ayah
"""
import sys, datetime

TOTAL, STEP, OFFSET = 6236, 2459, 1000
COUNTS = [7,286,200,176,120,165,206,75,129,109,123,111,43,52,99,128,111,110,98,135,112,78,118,64,77,227,93,88,69,60,34,30,73,54,45,83,182,88,75,85,54,53,89,59,37,35,38,29,18,45,60,49,62,55,78,96,29,22,24,13,14,11,11,18,12,12,30,52,52,44,28,28,20,56,40,31,50,40,46,42,29,19,36,25,22,17,19,26,30,20,15,21,11,8,8,19,5,8,8,11,11,8,3,9,5,4,7,3,6,3,5,4,5,6]
assert len(COUNTS) == 114 and sum(COUNTS) == TOTAL

def ayah_for_day(i):
    return ((i * STEP + OFFSET) % TOTAL + TOTAL) % TOTAL + 1

def to_key(n):
    for s, c in enumerate(COUNTS, 1):
        if n <= c:
            return s, n
        n -= c

def day_index(d):
    return (d - datetime.date(1970, 1, 1)).days

if __name__ == '__main__':
    days = int(sys.argv[1]) if len(sys.argv) > 1 else 30
    start = datetime.date.fromisoformat(sys.argv[2]) if len(sys.argv) > 2 else datetime.date.today()
    for k in range(days):
        d = start + datetime.timedelta(days=k)
        n = ayah_for_day(day_index(d))
        s, a = to_key(n)
        print(d.isoformat(), n, f'{s}:{a}')
