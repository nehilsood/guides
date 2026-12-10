"""Unit tests for check.py's rewrite: what is stripped from a Résumé Mastery page before it is public."""
from check import rewrite

ONE_PAGERS = ("<p>the walk-through for when they ask you to go deeper, the %d ledger sentences, and\n"
              "  the diagram checklist. Printed.</p>\n")


def test_the_one_pagers_ledger_count_is_stripped_whatever_the_count(tmp_path):
    for count in (80, 93):
        page = tmp_path / "resume-mastery" / "reference" / "one-pagers.html"
        page.parent.mkdir(parents=True, exist_ok=True)
        page.write_text('<link rel="icon" href="x">' + ONE_PAGERS % count, encoding="utf-8")
        assert rewrite(page)
        text = page.read_text(encoding="utf-8")
        assert "ledger" not in text
        assert "go deeper, and\n  the diagram checklist" in text
