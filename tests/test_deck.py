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


def test_length_and_notes(slides):
    assert 6 <= len(slides) <= 8
    assert all(len(s.notes_slide.notes_text_frame.text) > 100 for s in slides)


def test_numbers_match_the_pipeline(slides):
    deck = " ".join(words(s) for s in slides)
    for expected in (f"{K['jamuna_output_vs_plan_nov']:.0%}", f"{K['questioned_pay_bdt'] / 1e6:.2f} million", f"{K['unmatched_pay_bdt']:,.0f}",
                     f"{K['unsupported_ot_bdt']:,.0f}", f"{K['jamuna_sewing_start']} to {K['jamuna_sewing_end']}", str(K["leavers_by_unit"]["U3"])):
        assert expected in deck


def test_nothing_runs_off_the_slide(slides):
    for s in slides:
        for sh in s.shapes:
            assert sh.left >= 0 and sh.top >= 0
            assert sh.left + sh.width <= 12192000 + 1000 and sh.top + sh.height <= 6858000
