# Clonaar Memory usage

`usage.csv` gets one row a day, written by the Usage workflow on `main`
(`.github/workflows/usage.yml`). Nothing in it identifies anyone: these are the public counts GitHub
keeps for this repository and its release files.

| Column | What it counts |
| --- | --- |
| date | The day the row was written (UTC). |
| servers_used, checks_total, cloudflare_updates_total, docker_installs_total, cloudflare_repo_forks | Counts of the memory server, which is no longer developed here. Empty from 2026-12-19 on. |
| stars, forks | This repository's stars and forks. |
| npm_filter_day, npm_client_day, npm_tools_day | npm downloads of `@clonaar/filter`, `@clonaar/client` and `@clonaar/tools` on the day before the row's date. npm counts every download, robots and mirrors included. |
| pypi_day | PyPI downloads of `clonaar-memory` the day before, without known mirrors (pypistats.org). |
| pypi_day_with_os | The part of pypi_day that reported an operating system. `pip` always reports one, so this is the closer count of people. |
| hf_dataset_downloads_total, hf_dataset_likes | The Memory Sharing Benchmark on Hugging Face: all-time downloads and likes. |

A column left empty means its source did not answer that day. Rows written before a column existed are empty in it.
