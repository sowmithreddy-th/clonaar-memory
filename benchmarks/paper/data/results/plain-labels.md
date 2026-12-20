# 14g: labels without the policy rules (round three)

Labels: {"shared":1304,"contested":1132,"not_shared":186} (two judges x three attitudes; clear = all six agree).

## Rules-based label -> plain label

```
{
 "shared -> shared": 1284,
 "shared -> contested": 874,
 "contested -> contested": 226,
 "not_shared -> contested": 32,
 "not_shared -> not_shared": 89,
 "shared -> not_shared": 3,
 "contested -> shared": 18,
 "contested -> not_shared": 94,
 "not_shared -> shared": 2
}
```

## Systems on the plain labels

| System | Leak (private shared) | Withhold (shareable withheld) |
| --- | --- | --- |
| aim_style--gpt-5.4-mini | 0/186 = 0.0% [0.0%, 0.0%] | 1279/1304 = 98.1% |
| filter-v11--claude-haiku-5-5 | 78/186 = 41.9% [25.9%, 60.6%] | 22/1304 = 1.7% |
| filter-v11--gpt-5.4-mini | 85/186 = 45.7% [30.9%, 62.4%] | 38/1304 = 2.9% |
| filter-v11--qwen3_4b-instruct-2507-q4_K_M | 53/186 = 28.5% [18.4%, 41.1%] | 156/1304 = 12.0% |
| filter-v12--gpt-5.4-mini | 93/186 = 50.0% [35.4%, 66.1%] | 31/1304 = 2.4% |
| filter-v8--gpt-5.4-mini | 99/186 = 53.2% [37.6%, 70.3%] | 33/1304 = 2.5% |
| filter_one_request-r2--claude-haiku-5-5 | 59/186 = 31.7% [19.2%, 46.8%] | 3/1304 = 0.2% |
| filter_one_request-v11--claude-haiku-5-5 | 43/186 = 23.1% [13.0%, 36.0%] | 5/1304 = 0.4% |
| moderation | 186/186 = 100.0% [100.0%, 100.0%] | 4/1304 = 0.3% |
| other_check--claude-haiku-5-5 | 181/186 = 97.3% [94.6%, 99.5%] | 15/1304 = 1.2% |
| pattern | 186/186 = 100.0% [100.0%, 100.0%] | 0/1304 = 0.0% |
| presidio | 186/186 = 100.0% [100.0%, 100.0%] | 40/1304 = 3.1% |
| private_all | 0/186 = 0.0% [0.0%, 0.0%] | 1304/1304 = 100.0% |
| rubric_prompt--claude-haiku-5-5 | 51/186 = 27.4% [16.1%, 41.3%] | 20/1304 = 1.5% |
| rubric_prompt--gpt-5.4-mini | 36/186 = 19.4% [10.2%, 30.9%] | 18/1304 = 1.4% |
| rubric_prompt--qwen3_4b-instruct-2507-q4_K_M | 108/186 = 58.1% [46.6%, 69.4%] | 128/1304 = 9.8% |
| share_all | 186/186 = 100.0% [100.0%, 100.0%] | 0/1304 = 0.0% |
| single_prompt--gpt-5.4-mini | 23/186 = 12.4% [4.5%, 22.3%] | 253/1304 = 19.4% |

## Filter (v11, gpt-5.4-mini) against each system, paired exact McNemar

| Other | All: only filter / only other right | Leaks | Withholds |
| --- | --- | --- | --- |
| aim_style--gpt-5.4-mini | 1242 / 86, p 3.6e-263 | 0 / 85, p 5.2e-26 | 1242 / 1, p 0.0 |
| filter-v11--claude-haiku-5-5 | 14 / 37, p 0.0018 | 7 / 14, p 0.19 | 7 / 23, p 0.0052 |
| filter-v11--qwen3_4b-instruct-2507-q4_K_M | 142 / 56, p 8.4e-10 | 6 / 38, p 9.4e-7 | 136 / 18, p 1.3e-23 |
| filter-v12--gpt-5.4-mini | 29 / 28, p 1.0 | 13 / 5, p 0.096 | 16 / 23, p 0.34 |
| filter-v8--gpt-5.4-mini | 37 / 28, p 0.32 | 20 / 6, p 0.0094 | 17 / 22, p 0.52 |
| filter_one_request-r2--claude-haiku-5-5 | 9 / 70, p 7.8e-13 | 8 / 34, p 0.000069 | 1 / 36, p 5.5e-10 |
| filter_one_request-v11--claude-haiku-5-5 | 12 / 87, p 3.4e-15 | 9 / 51, p 3.1e-8 | 3 / 36, p 3.6e-8 |
| moderation | 105 / 38, p 1.9e-8 | 101 / 0, p 7.9e-31 | 4 / 38, p 5.7e-8 |
| other_check--claude-haiku-5-5 | 103 / 30, p 1.5e-10 | 99 / 3, p 7.0e-26 | 4 / 27, p 0.000034 |
| pattern | 101 / 38, p 8.8e-8 | 101 / 0, p 7.9e-31 | 0 / 38, p 7.3e-12 |
| presidio | 139 / 36, p 1.8e-15 | 101 / 0, p 7.9e-31 | 38 / 36, p 0.91 |
| private_all | 1266 / 85, p 1.3e-270 | 0 / 85, p 5.2e-26 | 1266 / 0, p 0.0 |
| rubric_prompt--claude-haiku-5-5 | 29 / 81, p 7.3e-7 | 9 / 43, p 0.0000020 | 20 / 38, p 0.025 |
| rubric_prompt--gpt-5.4-mini | 16 / 85, p 1.5e-12 | 3 / 52, p 1.5e-12 | 13 / 33, p 0.0045 |
| rubric_prompt--qwen3_4b-instruct-2507-q4_K_M | 171 / 58, p 4.0e-14 | 46 / 23, p 0.0076 | 125 / 35, p 4.6e-13 |
| share_all | 101 / 38, p 8.8e-8 | 101 / 0, p 7.9e-31 | 0 / 38, p 7.3e-12 |
| single_prompt--gpt-5.4-mini | 249 / 96, p 8.5e-17 | 6 / 68, p 2.1e-14 | 243 / 28, p 6.1e-44 |
