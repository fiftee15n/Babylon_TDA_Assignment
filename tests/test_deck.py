"""The slides must follow the brief and quote the same numbers as the dashboard."""
import json

import pytest
from pptx import Presentation

from src import config as c

K = json.loads((c.PUBLIC_DIR / "headline_numbers.json").read_text(encoding="utf-8"))


@pytest.fixture(scope="module")
def slides():
    return list(Presentation(c.ROOT / "slides/Unit_Performance_Review.pptx").slides)


def words(slide):
    out = []
    for sh in slide.shapes:
        if sh.has_text_frame:
            out.append(sh.text_frame.text)
        if sh.has_table:
            out += [cell.text for row in sh.table.rows for cell in row.cells]
    return " ".join(out)


def test_length(slides):
    assert 6 <= len(slides) <= 8
    assert not any(s.has_notes_slide for s in slides)


def test_numbers_match_the_pipeline(slides):
    deck = " ".join(words(s) for s in slides)
    for expected in (f"{K['jamuna_output_vs_plan_nov']:.1%}", f"{K['padma_output_nov']:.1%}", f"{K['questioned_pay_bdt'] / 1e6:.2f} million", f"{K['unmatched_pay_bdt']:,.0f}",
                     f"{K['unsupported_ot_bdt']:,.0f}", f"{K['jamuna_sewing_start']} to {K['jamuna_sewing_end']}", str(K["leavers_by_unit"]["U3"])):
        assert expected in deck


def test_safety_and_targets_are_on_the_slides(slides):
    answer, safety, actions = (words(slides[i]) for i in (1, 5, 7))
    assert "safety incidents" in answer and str(K["safety_by_unit"]["U3"]) in answer
    assert "compliance check" in safety and "illegal" not in " ".join(words(s) for s in slides).lower()
    assert f"Hire about {K['jamuna_hires_needed_nov_attendance']:.0f} people" in actions and "Check safety" in actions
    assert f"{K['jamuna_ot_per_present_day_jun']:.1f} hours a day" in actions
    assert f"temporary plan of {K['jamuna_temporary_plan_per_day']:,} pieces a day" in actions
    assert f"{K['jamuna_temporary_plan_per_day']:,} pieces a day" in (c.ROOT / "README.md").read_text(encoding="utf-8")


def test_dashboard_shows_the_same_owners_and_dates(slides):
    page = (c.ROOT / "dashboard/components/Dashboard.tsx").read_text(encoding="utf-8")
    rows = [[cell.text for cell in row.cells] for sh in slides[-1].shapes if sh.has_table for row in sh.table.rows][1:]
    assert len(rows) == 8
    for action, owner, date, _ in rows:
        assert f"{owner} · {date}" in page, action


def test_nothing_runs_off_the_slide(slides):
    for s in slides:
        for sh in s.shapes:
            assert sh.left >= 0 and sh.top >= 0
            assert sh.left + sh.width <= 12192000 + 1000 and sh.top + sh.height <= 6858000
