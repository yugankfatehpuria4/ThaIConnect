"""Apply CHANGES.md to Minor.tex and write Major.tex.

Each FIND block must appear exactly once at the moment it is applied, so the
list stays exact. Run:  python3 apply_changes.py
"""
import re
from pathlib import Path

here = Path(__file__).parent
text = (here / 'Minor.tex').read_text()
changes = (here / 'CHANGES.md').read_text()

pattern = re.compile(
    r'^## (C\d+)[^\n]*\n.*?\*\*FIND:\*\*\n```latex\n(.*?)\n```\n\*\*REPLACE WITH:\*\*\n```latex\n(.*?)\n```',
    re.S | re.M,
)
problems = 0
blocks = pattern.findall(changes)
for cid, find, replace in blocks:
    count = text.count(find)
    if count != 1:
        problems += 1
        print(f'{cid}: FIND appears {count} times')
        continue
    text = text.replace(find, replace)

print(f'{len(blocks)} changes read, {len(blocks) - problems} applied, {problems} problems')
if problems == 0:
    (here / 'Major.tex').write_text(text)
    print('wrote Major.tex')
