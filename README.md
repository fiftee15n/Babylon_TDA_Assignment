# How are our four factories really doing?

A review of four manufacturing units, June to November 2026: how they are doing, what should worry management, and where to act first.

- **Live dashboard:** _add the Vercel link here after publishing_
- **Slides:** [PowerPoint](slides/Unit_Performance_Review.pptx) or [PDF](slides/Unit_Performance_Review.pdf)

## The short answer

**Jamuna needs action now. Padma, Meghna and Karnaphuli are broadly stable.**

| What was measured at Jamuna                |      June |  November | What changed      |
| ------------------------------------------ | --------: | --------: | ----------------- |
| Work completed, compared with plan         |       97% |       77% | Down 20 points    |
| Pieces that failed the first quality check |      2.9% |      8.8% | 3 times higher    |
| Overtime per person per day                | 1.4 hours | 3.3 hours | More than doubled |
| Pieces made per person per day             |        29 |        30 | Almost the same   |
| People at work each day                    |       158 |       121 | 37 fewer people   |
| Safety incidents in the month              |         0 |        10 | 10 more           |

**What is going wrong**

1. **Longer hours are not helping.** Overtime more than doubled, but each person makes about the same number of pieces. Output fell because fewer people are at work.
2. **People are leaving.** Jamuna lost 49 people, and the other units lost 12 to 18 each. Its Sewing team shrank from 101 to 66.
3. **Some pay cannot be explained.** About BDT 1.26 million paid at Jamuna does not match staff or attendance records:
   - BDT 854,694 went in cash to 8 ID numbers that are not on the staff list.
   - BDT 403,870 went to 78 employees for overtime that attendance does not show.

   This pay needs checking. It is **not proof of fraud**.

**What to do first**

1. Check the unexplained pay before the next pay day.
2. Refill the Sewing team.
3. Reduce overtime step by step.
4. Compare staff, attendance and pay records every month before paying salaries.

## How the work was done

1. **Clean:** fix errors and remove repeated rows.
2. **Compare:** check whether staff, attendance and pay records agree.
3. **Measure:** calculate the results for each unit.
4. **Share:** show them in the dashboard and slides.

## Problems found in the data

The rule was simple: **correct a value only when other records prove the right answer. Otherwise, leave it blank or flag it.**

| Problem | What was done |
|---|---|
| The same unit, ID or date was written in different ways | Changed to one style |
| 1,154 repeated rows out of 97,282 | Removed |
| 18 numbers were ten times too big | Corrected |
| 803 overtime entries were blank or impossible, such as 99 hours in a day | Worked out from the time the person left |
| 40 final pay amounts were blank | Calculated with the company's pay formula |
| 6 daily production plans were blank | Filled with the unit's usual plan, which never changes |
| 18 quality-check figures were blank | Left blank, because any number would be a guess |
| 7 people were marked "Active" but had a leaving date | Counted as having left |
| 6 IDs in attendance were not on the staff list | Flagged and left out of the results |

The [full list of fixes](cleaned_data/data_quality_log.csv) gives the reason for each one.

## Assumptions

- Attendance records show the hours people really worked.
- More than 8 hours of overtime in one day is a typing mistake.
- Someone with no joining date joined just before their first day in attendance.
- The dashboard limits for "Act now" and "Watch" are my own judgement, not company targets.

## What this review cannot tell you

- **The exact cause.** Overtime and quality problems grew together, but that does not prove one caused the other.
- **Other possible reasons.** There was no information on orders, machines or product types.
- **Why everyone left.** 9 of the 49 people who left Jamuna have no reason recorded.

## Can the numbers be trusted?

The main numbers were counted a second time using separate code, and both counts match. Automatic tests also check the cleaning rules, the dashboard and the slides.

## What is in each folder

| Folder | What it holds |
|---|---|
| `cleaned_data` | The corrected data used by the dashboard |
| `dashboard` | The dashboard website |
| `slides` | The presentation |
| `src` and `run_pipeline.py` | The code that cleans the data and calculates the results |
| `tests` | The automatic checks |

The original files are not included because the company asked us not to share them. Employee IDs are replaced with codes, and no one's salary is shown.

## How to run it (for technical readers)

You need Python 3.13 and Node.js 24.

**See the dashboard.** The original files are not needed. Run this, then open http://localhost:3000:

```
cd dashboard
npm ci
npm run dev
```

**Rebuild the results.** Put the four original files in a folder called `data`, then run this from the main folder:

```
pip install -r requirements-dev.txt
python run_pipeline.py
python slides/build_deck.py
```

The PDF is saved from PowerPoint by hand.

**Run the tests.** Run `pytest` in the main folder. For the dashboard, run `npm run build` and then `npm run test:e2e` inside `dashboard` (needs Google Chrome). One group of tests is skipped if the original files are missing.

**Built with:** Python (pandas) for the data, and Next.js with TypeScript for the dashboard.

## Use of AI

I used Claude Code, an AI assistant, to help explore the data and to write the code, tests, dashboard, slides and this document. I chose the approach and tools, and I am responsible for the results.
