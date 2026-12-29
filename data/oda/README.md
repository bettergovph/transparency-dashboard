# ODA loans data

Builds the files behind `/loans` from the ODA Portfolio Reviews of the Department of Economy, Planning, and
Development (DEPDev, formerly NEDA).

| File in `public/data/oda/` | Contents |
| --- | --- |
| `loans.json` | One row per loan per yearly list. Rows are arrays in the order of `metadata.fields`. |
| `descriptions.json` | Project descriptions, by `project\|key`. |
| `aggregates/yearly_totals.json` | Loan count and net commitment stated in each report, 2001 to 2025. |

Amounts are in **millions of US dollars**. A loan is listed in every year it stays active, so never add
commitments across years.

## Rebuild

Put the reports in `data/oda/reports`, in one folder per year (`reports/2006` to `reports/2025`), as published. The
2023 to 2025 annexes stay zipped. Then:

```bash
pip install -r data/requirements.txt   # pdftotext comes with poppler-utils
npm run oda:pipeline                   # Reports → JSON, then test the result

# Individual steps:
npm run oda:extract                    # Reports → work/annexes.json and loans_2025.csv
npm run oda:build-loans                # Clean the lists and write public/data/oda
npm run test:loans-data                # Check the JSON files
```

`build_loans.py` prints each year's count and total beside the figures in the report, and any loan to look at by
hand. A ⚠ on 2015 is expected (see below).

## Search

The search on the home page finds loans in the MeiliSearch index `oda`. After the JSON files change:

```bash
npm run oda:reload                     # Import the loans and configure the index

# Individual steps:
npm run oda:import                     # public/data/oda → MeiliSearch
npm run oda:configure-search           # Searchable, filterable and sortable fields
```

Set `VITE_MEILISEARCH_HOST` and `VITE_MEILISEARCH_API_KEY` in `.env` first. The key needs write access. If the site uses
a separate search key limited to certain indexes, add `oda` to it. Until the index exists, the home page search works
as before, without loans. The Browse loans page filters the JSON files in the browser and does not need the index.

## Corrections and gaps

- **2001–2005, 2016–2018:** the reports give totals only. There is no list of active loans.
- **2014:** Annex 2-C prints net commitments beside the wrong loans. The total is right, so it is kept and each
  loan's amount is left empty.
- **2015:** the list has 69 loans worth US$12.01 billion. The report states 73 loans worth US$12.66 billion. The
  column headed "Effectivity Date" holds revised closing dates, so effectivity is left empty.
- **2017:** the report gives both 70 loans and 58 + 11. The dataset uses 70.
- **2021:** Annex 2-G prints loan IDs beside the wrong titles. IDs are matched by title, signing date and amount
  from the 2020 and 2022 lists.
- **2024:** Annex 2-A has no loan IDs. They come from Annexes 3-A and 3-B.
- **Areas:** the lists name regions, not provinces, and do not split a loan between regions. The 2019 and 2020
  lists have no areas; loans take theirs from later lists. Earlier years mostly have none.
- **Type and sector** are filled the same way when a list leaves them out.
- **Loan IDs:** some lists print an ID short, mistyped or in another form. `97430-PH` is `9743-PH`, for example, and
  `TF17646` is `TF017646`. `key` is the same in every year, so use it to count loans across years. The IDs are matched
  by partner, dates and amount in `build_loans.py`.
- **"Nationwide except NCR"** and similar entries become the list of the other regions.
- **Projects** group loans that share an ID or a title. Phases, tranches and subprograms stay separate.
