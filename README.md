# How are our four factories really doing?

A review of four manufacturing units, June to November 2026: how they are doing, what should worry management, and where to act first.

- **Live dashboard:** https://babylontdatamal.vercel.app
- **Slides:** [PowerPoint](slides/Unit_Performance_Review.pptx) or [PDF](slides/Unit_Performance_Review.pdf)

Prepared by **Jahangir Alam Tamal**, candidate for the Trainee Data Analyst position

## Where to find everything

| Required | What is included | Where to find it |
|---|---|---|
| **README** | Live dashboard link | [Open the dashboard](https://babylontdatamal.vercel.app) |
| | How to run the work | [How to run it](#how-to-run-it-for-technical-readers) |
| | Data-quality findings | [Problems found in the data](#problems-found-in-the-data) and the [full list of fixes](cleaned_data/data_quality_log.csv) |
| | Assumptions | [Assumptions](#assumptions) |
| | Limitations | [What this review cannot tell you](#what-this-review-cannot-tell-you) |
| | How AI was used | [Use of AI](#use-of-ai) |
| **Code** | Runs everything in order | [run_pipeline.py](run_pipeline.py) |
| | Cleaning rules | [src/clean.py](src/clean.py) |
| | Comparing staff, attendance and pay records | [src/reconcile.py](src/reconcile.py) |
| | Formula for every measure | [src/metrics.py](src/metrics.py) |
| | Automatic checks | [tests](tests) and [dashboard/tests](dashboard/tests) |
| **Dashboard source** | Website code (Next.js and TypeScript) | [dashboard](dashboard) |
| **Cleaned data** | The exact file the dashboard reads | [dashboard.json](dashboard/data/dashboard.json) |
| | The same results as tables | [Monthly](cleaned_data/unit_monthly.csv), [daily](cleaned_data/unit_daily.csv) and [all files](cleaned_data) |
| **Presentation** | 8 slides | [PowerPoint](slides/Unit_Performance_Review.pptx) or [PDF](slides/Unit_Performance_Review.pdf) |

All the data work is in Python. No notebooks, SQL, Power Query or Power BI files were used, so there are none to include.

## The short answer

**Jamuna needs action now. Padma needs watching.** Padma's output slipped every month, from 99.4% to 95.6% of plan. Meghna and Karnaphuli are broadly stable.

| What was measured at Jamuna                |      June |  November | What changed      |
| ------------------------------------------ | --------: | --------: | ----------------- |
| Work completed, compared with plan         |     97.2% |     77.4% | Down 20 points    |
| Pieces that failed the first quality check |      2.9% |      8.8% | 3 times higher    |
| Overtime per person per day                | 1.4 hours | 3.3 hours | More than doubled |
| Pieces made per person per day             |        29 |        30 | Almost the same   |
| People at work each day                    |       158 |       121 | 37 fewer people   |
| Safety incidents in the month              |         0 |        10 | 10 more           |
| Working weeks longer than 60 hours         |        3% |       46% | Peaked at 51% in August |
| Pieces short of plan each day              |       133 |     1,076 | 8 times higher    |
| Overtime cost for each piece made          |   BDT 4.7 |  BDT 12.3 | More than doubled |
| Payroll cost for each piece made           |  BDT 30.8 |  BDT 39.5 | 28% higher        |

**What is going wrong**

1. **Safety is getting worse.** Jamuna had 27 safety incidents in six months. The other three units had 22 together. Its log also notes three fatigue complaints and two needle injuries marked "long shift".

   In November, 46% of working weeks there were longer than 60 hours, the normal weekly limit. This **needs a compliance check**. It does not show that a law was broken.
2. **Longer hours are not helping.** Overtime more than doubled, but each person makes about the same number of pieces. Output fell because fewer people are at work.
3. **People are leaving.** Jamuna lost 49 people, about 32% of its staff. The other units lost 9% to 13%. Jamuna's Sewing team shrank from 101 to 66.
4. **Some pay cannot be explained.** About BDT 1.26 million paid at Jamuna does not match staff or attendance records:
   - BDT 854,694 went in cash to 8 ID numbers that are not on the staff list.
   - BDT 403,870 went to 78 employees for overtime that attendance does not show.

   This pay needs checking. It is **not proof of fraud**.

5. **Jamuna pays more for less.** From June to November its payroll rose 2% while output fell 20%. Leaving out the unexplained pay, each piece still cost more: BDT 36.3 in November against BDT 30.8 in June.

**What to do first**

1. Check safety and working hours at Jamuna.
2. Check the unexplained pay before the next pay day.
3. Hire about 43 people for Jamuna, Sewing first, and replace anyone else who leaves. About 33 would be enough if attendance returns to June's level.
4. Until then, give Jamuna a temporary plan of about 3,670 pieces a day instead of 4,750. That is what the team makes now. Keep reporting against 4,750 so the shortfall stays visible, and raise the plan as people join.
5. As new people join, bring overtime down to June's level of 1.4 hours a day.
6. Compare staff, attendance and pay records every month before paying salaries.
7. Find out why Padma's output is slipping.

## How the work was done

1. **Clean:** fix errors and remove repeated rows.
2. **Compare:** check whether staff, attendance and pay records agree.
3. **Measure:** calculate the results for each unit.
4. **Share:** show them in the dashboard and slides.

## What was measured

**Main measures.** These show whether a unit is doing well or badly.

| Measure | What it tells you |
|---|---|
| Output vs plan | Did the unit make what it was asked to make? |
| Production gap | How many pieces short is it each day? |
| Rework rate | How much work failed the first quality check? |
| Overtime per person | How long are people working? |
| Pieces per person | How much does each person make in a day? |
| Absence rate | How often are people missing? |
| People at work | How many people are there to do the job? |
| Turnover rate | What share of the staff is leaving? |
| Overtime cost per piece | Is overtime money producing more? |
| Payroll cost per piece | How much pay goes into each piece? |
| Downtime per day | How much production time is lost? |
| Safety incidents | Are people getting hurt? |
| Working weeks over 60 hours | Are people working too long? |

**Background numbers.** The main measures are calculated from these or explained by them.

| Number | What it is | Used for |
|---|---|---|
| Active headcount | People employed at the end of the period | Turnover rate |
| New hires | People who joined | Headcount and turnover rate |
| Workforce distribution | People in each department | Finding where staff were lost |
| Total overtime hours | All overtime hours worked | Overtime per person |
| Average net salary | Total net pay ÷ number of payslips | Payroll cost per piece |
| Planned production | Pieces the unit was asked to make | Output vs plan, production gap |
| Actual production | Pieces the unit made | Output vs plan, costs per piece |
| Rework quantity | Pieces that failed the first check | Rework rate |
| Total downtime | All production minutes lost | Downtime per day |

**Why are they in the background?** Most are plain totals. A bigger unit gets a bigger number whether it is doing well or badly, so comparing totals would be unfair. Rates and "per person" or "per piece" figures are fairer. The dashboard has a **Background numbers** tab with all the values.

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
- Overtime is used as the company recorded it: time after 17:00, rounded down to the half hour. Everyone present counts as working a full 8-hour shift, because no one clocked in late or left before 17:00.
- More than 8 hours of overtime in one day is a typing mistake.
- Someone with no joining date joined just before their first day in attendance.
- Turnover rate is the number of people who left ÷ the average of the starting and ending headcount.
- A working week runs from Saturday to Thursday. Its length is 8 hours for each day present, plus overtime.
- Weeks over 60 hours are counted in full weeks only. The part-weeks of 1 to 4 June and 28 to 30 November are left out of this one measure, because nobody can work 60 hours in three or four days.
- The normal weekly limit is 60 hours, overtime included. This comes from a [public guide](https://mihcm.com/blog/working-hours-overtime-and-attendance-compliance-in-bangladesh), not from the company's files.
- The hiring estimate assumes each person keeps making as many pieces as in November.
- Costs per piece use all pay recorded, including Jamuna's unexplained pay, unless stated.
- The dashboard limits for "Act now" and "Watch" are my own judgement, not company targets.

## What this review cannot tell you

- **The exact cause.** Overtime and quality problems grew together, but that does not prove one caused the other.
- **Other possible reasons.** There was no information on orders, machines or product types.
- **Whether any working-hours law was broken.** The company's files give no weekly limit, so Compliance should confirm which one applies.
- **The exact number of injuries.** On 6 August the log notes a needle injury but counts no incident, so the true number may be higher.
- **Why everyone left.** 9 of the 49 people who left Jamuna have no reason recorded.

## Can the numbers be trusted?

The main numbers were counted a second time using separate code, and both counts match. Automatic tests also check the cleaning rules, the dashboard and the slides.

## What is not included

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

I used Claude Code, an AI assistant, to support this project. It assisted with data exploration, writing the code and test cases, and drafting this document. I sketched the initial dashboard layout, then developed and refined it with Claude's assistance. I also defined the content of the slides and developed them with Claude based on my instructions. I chose the approach and tools, and I take full responsibility for the results.
