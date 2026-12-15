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


def test_forbidden_catches_tokens_home_paths_and_assistant_attribution():
    from check import FORBIDDEN
    def hits(text):
        return [name for name, rule in FORBIDDEN if rule.search(text)]
    assert hits("token github_pat_" + "A1" * 15) == ["GitHub token"]
    assert hits("ghp_" + "a" * 36) == ["GitHub token"]
    assert hits("AKIA" + "A" * 16) == ["API key"]
    assert hits("-----BEGIN RSA PRIVATE KEY-----") == ["API key"]
    assert hits("open ~/personal/study-guides") == ["home path"]
    assert hits("see ~/.claude/skills") == ["home path"]
    assert hits("Co-Authored-By: someone <x@example.com>") == ["assistant attribution"]
    assert hits("Generated with Claude Code") == ["assistant attribution"]
    # Course text that only looks close stays clean
    for text in ("Generated with care from the notes", "cd ~/project", "the ghp_ prefix", "a CLAUDE.md file"):
        assert hits(text) == [], text
