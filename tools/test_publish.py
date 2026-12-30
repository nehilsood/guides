"""publish.sh without a publish: a dry run and a build leave this repo as they found it.

Run from the repo root: uv run --with pytest pytest -q tools/ (about a minute: each run checks every workspace).
"""
import subprocess
from pathlib import Path

import pytest

SITE = Path(__file__).resolve().parent.parent


def run(*args):
    return subprocess.run([str(SITE / "publish.sh"), *args], capture_output=True, text=True, stdin=subprocess.DEVNULL)


def status():
    return subprocess.run(["git", "-C", str(SITE), "status", "--porcelain"], capture_output=True, text=True).stdout


@pytest.fixture(autouse=True)
def repo_untouched():
    before = status()
    yield
    assert status() == before


def test_unknown_option_stops_before_anything():
    r = run("--dry")
    assert r.returncode == 2
    assert "usage" in r.stderr


def test_dry_run_leaves_the_repo_alone():
    # The sync mirrors each course folder with --delete, so a dry run that synced into this repo would remove this.
    marker = SITE / "sde2-plan" / "untracked-marker.txt"
    marker.write_text("kept")
    try:
        r = run("--dry-run")
        assert r.returncode == 0, r.stderr
        assert "Dry run: nothing committed." in r.stdout or "Nothing changed since the last publish." in r.stdout
        assert marker.exists()
    finally:
        marker.unlink(missing_ok=True)


def test_build_writes_the_site_to_a_new_folder(tmp_path):
    out = tmp_path / "site"
    r = run("--build", str(out))
    assert r.returncode == 0, r.stderr
    for page in ["index.html", "sde2-plan/index.html", "system-design-school/lessons/index.html", "interview-prep/index.html", "resume-mastery/lessons/index.html", "agent-questions/index.html"]:
        assert (out / page).is_file(), page
    assert 'href="agent-questions/index.html"' in (out / "index.html").read_text()
    assert 'rel="icon"' in (out / "agent-questions/index.html").read_text()
    assert not (out / ".git").exists()
    assert "check: " in r.stdout and "pages clean" in r.stdout


def test_build_refuses_a_folder_with_files_in_it(tmp_path):
    keep = tmp_path / "notes.txt"
    keep.write_text("mine")
    r = run("--build", str(tmp_path))
    assert r.returncode == 1
    assert "isn't empty" in r.stderr
    assert keep.read_text() == "mine" and len(list(tmp_path.iterdir())) == 1


@pytest.fixture
def other_plan(tmp_path):
    """A second checkout of the plan with one file main's site does not have, as a branch's worktree would be.

    The plan's own checks follow its cards' links into the guide workspaces beside it, so the copy gets links to them.
    """
    for workspace in SITE.parent.iterdir():
        if workspace.is_dir() and workspace.name != "sde2-plan":
            (tmp_path / workspace.name).symlink_to(workspace)
    plan = tmp_path / "plan"
    subprocess.run(["git", "clone", "-q", str(SITE.parent / "sde2-plan"), str(plan)], check=True)
    (plan / "site" / "zz-plan-from-marker.txt").write_text("from the other checkout")
    return plan


def test_build_reads_the_plan_from_another_checkout(tmp_path, other_plan):
    # A branch's site can be built and looked at before it is merged: the plan comes from the folder named.
    out = tmp_path / "site"
    r = run("--build", str(out), "--plan-from", str(other_plan))
    assert r.returncode == 0, r.stderr
    assert (out / "sde2-plan" / "zz-plan-from-marker.txt").read_text() == "from the other checkout"


def test_dry_run_counts_the_changed_files_of_each_workspace(other_plan):
    # A publish sends every workspace's waiting changes, not only the one being worked on: each is named with its count.
    r = run("--dry-run", "--plan-from", str(other_plan))
    assert r.returncode == 0, r.stderr
    assert "Changes by workspace:" in r.stdout
    counts = dict(reversed(line.split()) for line in r.stdout.split("Changes by workspace:")[1].splitlines() if len(line.split()) == 2 and line.split()[0].isdigit())
    assert int(counts["sde2-plan"]) >= 1, r.stdout


def test_a_publish_never_reads_the_plan_from_another_checkout(tmp_path):
    r = run("--plan-from", str(tmp_path))
    assert r.returncode == 2
    assert "usage" in r.stderr
