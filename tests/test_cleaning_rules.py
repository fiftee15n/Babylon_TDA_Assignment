"""Does each standardiser handle every format seen in the raw files?"""
import math

import pandas as pd
import pytest

from src.clean import clean_date, clean_department, clean_id, clean_month, clean_number, clean_status, clean_unit, minutes


@pytest.mark.parametrize("raw", ["EMP-90509", "90509", "emp 90509", "EMP 90509", "EMP90509", " emp-90509 "])
def test_id_formats(raw):
    assert clean_id(raw) == "EMP-90509"


@pytest.mark.parametrize("raw", ["", "EMP-9050", "905099", "ABC-90509", "nan"])
def test_bad_ids_are_rejected_not_guessed(raw):
    assert clean_id(raw) is None


@pytest.mark.parametrize("raw,code", [("Padma", "U1"), ("padma ", "U1"), ("MEGHNA", "U2"), ("U-02", "U2"), ("Jamuna Unit", "U3"),
                                      ("Unit-3", "U3"), ("U3", "U3"), ("Karnaphuli", "U4"), ("U-04", "U4")])
def test_unit_formats(raw, code):
    assert clean_unit(raw) == code


@pytest.mark.parametrize("raw", ["", "U5", "Unit-0", "Surma"])
def test_unknown_units_are_rejected(raw):
    assert clean_unit(raw) is None


@pytest.mark.parametrize("raw", ["2026-08-04", "04/08/2026", "04.08.2026", "04-Aug-26", pd.Timestamp("2026-08-04")])
def test_dates_are_day_first(raw):
    assert clean_date(raw) == pd.Timestamp("2026-08-04")


def test_impossible_date_is_blank():
    assert pd.isna(clean_date("31/02/2026")) and pd.isna(clean_date("08/23/2026"))


@pytest.mark.parametrize("raw", ["2026-09", "09/2026", "Sep-26", "September 2026"])
def test_month_formats(raw):
    assert clean_month(raw) == "2026-09"


@pytest.mark.parametrize("raw,value", [(17750, 17750), ("BDT 17,750", 17750), ("3,664 pcs", 3664), ("-3", -3), ("1.5", 1.5)])
def test_numbers(raw, value):
    assert clean_number(raw) == value


def test_blank_number_stays_blank():
    assert math.isnan(clean_number("")) and math.isnan(clean_number(None))


def test_small_standardisers():
    assert [clean_status(s) for s in ("p", "Present", "Absent", "A", "Leave", "?")] == ["P", "P", "A", "A", "L", None]
    assert [clean_department(s) for s in ("Sewng", "SEWING", "sewing ", "", "HR & Admin")] == ["Sewing"] * 3 + ["Not recorded", "HR & Admin"]
    assert minutes("18:05") == 1085 and math.isnan(minutes(""))
