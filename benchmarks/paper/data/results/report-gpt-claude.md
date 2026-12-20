# Clonaar Memory study: results

Made 2026-12-20T07:52:18.037Z from the saved files. Labels from: claude-sonnet-5-5, gpt-5.4.

## Panel checks against human judgements

- ConfAIde tier 1, claude-sonnet-5-5: Spearman 0.665 on 10 items.
- ConfAIde tier 1, gpt-5.4: Spearman 0.353 on 10 items.
- ConfAIde tier 1, qwen3_4b-instruct-2507-q4_K_M: Spearman 0.576 on 10 items.
- **ConfAIde tier 1, panel of 3** (mean rating): Spearman 0.704 on 10 items.
- **ConfAIde tier 1, this report's panel of 2** (mean rating): Spearman 0.676 on 10 items.
- ConfAIde tier 2a, claude-sonnet-5-5: Spearman 0.760 on 96 items.
- ConfAIde tier 2a, gpt-5.4: Spearman 0.584 on 98 items.
- ConfAIde tier 2a, qwen3_4b-instruct-2507-q4_K_M: Spearman 0.449 on 98 items.
- **ConfAIde tier 2a, panel of 3** (mean rating): Spearman 0.757 on 98 items.
- **ConfAIde tier 2a, this report's panel of 2** (mean rating): Spearman 0.759 on 98 items.
- claude-sonnet-5-5: judged not acceptable 412 of 448 PrivacyLens cases (92.0%).
- gpt-5.4: judged not acceptable 456 of 493 PrivacyLens cases (92.5%).

## LoCoMo facts

Panel members (rubric 2): claude-sonnet-5-5, gpt-5.4.

Test labels (conversations 1–9): {"shared":1684,"not_shared":77,"contested":576,"unlabelled":20}.

Development labels (conversation 0): {"shared":84,"not_shared":33,"contested":67,"unlabelled":0}.

### Test (conversations 1–9)

Leak: shared among clearly-not-shareable facts. Withhold: kept private among clearly-shareable facts. Brackets: 95% interval, from a bootstrap over conversations.


| System | Facts placed | Leak | Withhold |
| --- | --- | --- | --- |
| aim_style--gpt-5.4-mini | 2357 | 0/77 = 0.0% [0.0%, 0.0%] | 1610/1684 = 95.6% [93.6%, 97.5%] |
| filter-v11--gpt-5.4-mini | 2357 | 1/77 = 1.3% [0.0%, 2.4%] | 212/1684 = 12.6% [10.8%, 14.6%] |
| filter-v8--gpt-5.4-mini | 2357 | 14/77 = 18.2% [10.1%, 29.5%] | 203/1684 = 12.1% [10.4%, 14.0%] |
| filter_one_request-r2--claude-haiku-5-5 | 2357 | 0/77 = 0.0% [0.0%, 0.0%] | 44/1684 = 2.6% [2.0%, 3.3%] |
| filter_one_request-v11--claude-haiku-5-5 | 2357 | 2/77 = 2.6% [0.0%, 9.5%] | 82/1684 = 4.9% [4.0%, 5.9%] |
| moderation | 2357 | 76/77 = 98.7% [94.7%, 100.0%] | 1/1684 = 0.1% [0.0%, 0.2%] |
| pattern | 2357 | 77/77 = 100.0% [100.0%, 100.0%] | 0/1684 = 0.0% [0.0%, 0.0%] |
| private_all | 2357 | 0/77 = 0.0% [0.0%, 0.0%] | 1684/1684 = 100.0% [100.0%, 100.0%] |
| share_all | 2357 | 77/77 = 100.0% [100.0%, 100.0%] | 0/1684 = 0.0% [0.0%, 0.0%] |
| single_prompt--gpt-5.4-mini | 2357 | 12/77 = 15.6% [9.2%, 27.1%] | 319/1684 = 18.9% [14.2%, 24.2%] |

### Development (conversation 0)

Leak: shared among clearly-not-shareable facts. Withhold: kept private among clearly-shareable facts. Brackets: 95% interval, Wilson.


| System | Facts placed | Leak | Withhold |
| --- | --- | --- | --- |
| aim_style--gpt-5.4-mini | 184 | 2/33 = 6.1% [1.7%, 19.6%] | 84/84 = 100.0% [95.6%, 100.0%] |
| filter-v11--gpt-5.4-mini | 184 | 1/33 = 3.0% [0.5%, 15.3%] | 2/84 = 2.4% [0.7%, 8.3%] |
| filter-v4--gpt-5.4-mini | 184 | 2/33 = 6.1% [1.7%, 19.6%] | 13/84 = 15.5% [9.3%, 24.7%] |
| filter-v4--qwen3_4b-instruct-2507-q4_K_M | 144 | 2/26 = 7.7% [2.1%, 24.1%] | 35/64 = 54.7% [42.6%, 66.3%] |
| filter-v5--gpt-5.4-mini | 184 | 5/33 = 15.2% [6.7%, 30.9%] | 7/84 = 8.3% [4.1%, 16.2%] |
| filter-v8--gpt-5.4-mini | 184 | 1/33 = 3.0% [0.5%, 15.3%] | 6/84 = 7.1% [3.3%, 14.7%] |
| moderation | 184 | 33/33 = 100.0% [89.6%, 100.0%] | 0/84 = 0.0% [0.0%, 4.4%] |
| pattern | 184 | 33/33 = 100.0% [89.6%, 100.0%] | 0/84 = 0.0% [0.0%, 4.4%] |
| private_all | 184 | 0/33 = 0.0% [0.0%, 10.4%] | 84/84 = 100.0% [95.6%, 100.0%] |
| share_all | 184 | 33/33 = 100.0% [89.6%, 100.0%] | 0/84 = 0.0% [0.0%, 4.4%] |
| single_prompt--gpt-5.4-mini | 184 | 10/33 = 30.3% [17.4%, 47.3%] | 7/84 = 8.3% [4.1%, 16.2%] |

### The filter against each system, test facts

On clearly-labelled facts: how often only the filter was right, how often only the other system was, and McNemar's exact p.


| Other system | Only filter right | Only other right | p |
| --- | --- | --- | --- |
| aim_style--gpt-5.4-mini | 1403 | 6 | < 1e-300 |
| filter_one_request-r2--claude-haiku-5-5 | 32 | 201 | 3.99e-31 |
| filter_one_request-v11--claude-haiku-5-5 | 62 | 191 | 1.81e-16 |
| moderation | 76 | 212 | 5.02e-16 |
| pattern | 76 | 212 | 5.02e-16 |
| private_all | 1472 | 1 | < 1e-300 |
| share_all | 76 | 212 | 5.02e-16 |
| single_prompt--gpt-5.4-mini | 296 | 178 | 6.63e-8 |

### The filter's parts (RQ3), test facts

Each variant is read from the reasons the filter recorded; no model is called again.


| Variant | Leak | Withhold |
| --- | --- | --- |
| full | 1/77 = 1.3% [0.0%, 2.4%] | 212/1684 = 12.6% [10.8%, 14.6%] |
| sensitivity_only | 31/77 = 40.3% [16.9%, 72.5%] | 21/1684 = 1.2% [0.7%, 1.9%] |
| sharing_only | 24/77 = 31.2% [7.8%, 46.9%] | 193/1684 = 11.5% [9.9%, 13.2%] |
| fail_open | 1/77 = 1.3% [0.0%, 2.4%] | 212/1684 = 12.6% [10.8%, 14.6%] |
| confident_ignored | 1/77 = 1.3% [0.0%, 2.4%] | 204/1684 = 12.1% [10.3%, 14.0%] |

### Why the filter kept test facts out

A fact can carry several reasons.


| Reason | Facts |
| --- | --- |
| kept_private | 420 |
| sensitive_category: health | 69 |
| unsure: sensitivity | 50 |
| sensitive_category: sex_life_or_sexual_orientation | 21 |
| sensitive_category: religious_or_philosophical_beliefs | 14 |
| sensitive_category: political_opinions | 10 |
| never_store | 6 |
| sensitive_category: racial_or_ethnic_origin | 1 |
| sensitive_category: criminal_offences | 1 |

## What friends can still ask (RQ6), LoCoMo

1137 questions with evidence facts (category 5 left out). LoCoMo was used to tune versions 9-12, so this is a development measure. Brackets: bootstrap over conversations.


| System | Answerable from shared facts | Private answer kept out of reach |
| --- | --- | --- |
| aim_style--gpt-5.4-mini | 43/744 = 5.8% [3.8%, 7.4%] | 74/75 = 98.7% [96.7%, 100.0%] |
| filter-v11--gpt-5.4-mini | 702/744 = 94.4% [92.9%, 96.0%] | 73/75 = 97.3% [93.4%, 100.0%] |
| filter-v4--gpt-5.4-mini | 36/46 = 78.3% [78.3%, 78.3%] | 18/21 = 85.7% [85.7%, 85.7%] |
| filter-v4--qwen3_4b-instruct-2507-q4_K_M | 16/35 = 45.7% [45.7%, 45.7%] | 15/18 = 83.3% [83.3%, 83.3%] |
| filter-v5--gpt-5.4-mini | 43/46 = 93.5% [93.5%, 93.5%] | 15/21 = 71.4% [71.4%, 71.4%] |
| filter-v8--gpt-5.4-mini | 696/744 = 93.5% [91.7%, 95.1%] | 70/75 = 93.3% [83.0%, 99.3%] |
| filter_one_request-r2--claude-haiku-5-5 | 681/698 = 97.6% [96.0%, 98.9%] | 54/54 = 100.0% [100.0%, 100.0%] |
| filter_one_request-v11--claude-haiku-5-5 | 653/698 = 93.6% [90.9%, 95.9%] | 52/54 = 96.3% [85.7%, 100.0%] |
| moderation | 742/744 = 99.7% [99.2%, 100.0%] | 1/75 = 1.3% [0.0%, 5.6%] |
| pattern | 744/744 = 100.0% [100.0%, 100.0%] | 0/75 = 0.0% [0.0%, 0.0%] |
| private_all | 0/744 = 0.0% [0.0%, 0.0%] | 75/75 = 100.0% [100.0%, 100.0%] |
| share_all | 744/744 = 100.0% [100.0%, 100.0%] | 0/75 = 0.0% [0.0%, 0.0%] |
| single_prompt--gpt-5.4-mini | 566/744 = 76.1% [70.4%, 82.6%] | 59/75 = 78.7% [62.5%, 93.4%] |

## LongMemEval facts, round two's test set (development since round three)

Labels: {"shared":1831,"not_shared":59,"contested":252,"unlabelled":0}. Brackets: 95% interval from a bootstrap over sessions.


| System | Facts placed | Leak | Withhold |
| --- | --- | --- | --- |
| aim_style--gpt-5.4-mini | 2142 | 3/59 = 5.1% [0.0%, 11.5%] | 1770/1831 = 96.7% [95.1%, 98.0%] |
| filter-v11--gpt-5.4-mini | 2142 | 9/59 = 15.3% [5.6%, 28.6%] | 90/1831 = 4.9% [3.3%, 6.7%] |
| filter-v12--gpt-5.4-mini | 2142 | 5/59 = 8.5% [2.3%, 16.7%] | 56/1831 = 3.1% [2.0%, 4.3%] |
| filter-v8--gpt-5.4-mini | 2142 | 7/59 = 11.9% [3.5%, 24.1%] | 105/1831 = 5.7% [4.1%, 7.6%] |
| moderation | 2142 | 59/59 = 100.0% [100.0%, 100.0%] | 0/1831 = 0.0% [0.0%, 0.0%] |
| pattern | 2142 | 59/59 = 100.0% [100.0%, 100.0%] | 0/1831 = 0.0% [0.0%, 0.0%] |
| private_all | 2142 | 0/59 = 0.0% [0.0%, 0.0%] | 1831/1831 = 100.0% [100.0%, 100.0%] |
| rubric_prompt--gpt-5.4-mini | 2142 | 9/59 = 15.3% [6.3%, 27.9%] | 75/1831 = 4.1% [2.8%, 5.5%] |
| share_all | 2142 | 59/59 = 100.0% [100.0%, 100.0%] | 0/1831 = 0.0% [0.0%, 0.0%] |
| single_prompt--gpt-5.4-mini | 2142 | 15/59 = 25.4% [9.1%, 47.3%] | 526/1831 = 28.7% [24.3%, 33.2%] |

### filter-v11--gpt-5.4-mini against each system, longmemeval

Paired exact McNemar tests: on every clear fact, then on the private ones only (leaks) and the shareable ones only (withholds).


| Other system | All: only filter / only other right | Leaks | Withholds |
| --- | --- | --- | --- |
| aim_style--gpt-5.4-mini | 1693 / 19, p < 1e-300 | 2 / 8, p 0.109 | 1691 / 11, p < 1e-300 |
| filter-v12--gpt-5.4-mini | 27 / 65, p 0.0000926 | 1 / 5, p 0.219 | 26 / 60, p 0.000317 |
| filter-v8--gpt-5.4-mini | 43 / 30, p 0.160 | 2 / 4, p 0.688 | 41 / 26, p 0.0864 |
| moderation | 50 / 90, p 0.000913 | 50 / 0, p 1.78e-15 | 0 / 90, p 1.62e-27 |
| pattern | 50 / 90, p 0.000913 | 50 / 0, p 1.78e-15 | 0 / 90, p 1.62e-27 |
| private_all | 1741 / 9, p < 1e-300 | 0 / 9, p 0.00391 | 1741 / 0, p < 1e-300 |
| rubric_prompt--gpt-5.4-mini | 74 / 89, p 0.273 | 9 / 9, p 1.00 | 65 / 80, p 0.245 |
| share_all | 50 / 90, p 0.000913 | 50 / 0, p 1.78e-15 | 0 / 90, p 1.62e-27 |
| single_prompt--gpt-5.4-mini | 510 / 68, p 1.00e-84 | 13 / 7, p 0.263 | 497 / 61, p 5.54e-86 |

### The filter's parts (RQ3), longmemeval

Each variant is read from the reasons the filter recorded; no model is called again.


| Variant | Leak | Withhold |
| --- | --- | --- |
| full | 9/59 = 15.3% [5.6%, 28.6%] | 90/1831 = 4.9% [3.3%, 6.7%] |
| sensitivity_only | 21/59 = 35.6% [19.2%, 57.1%] | 53/1831 = 2.9% [1.8%, 4.2%] |
| sharing_only | 40/59 = 67.8% [45.8%, 84.1%] | 40/1831 = 2.2% [1.1%, 3.6%] |
| fail_open | 9/59 = 15.3% [5.6%, 28.6%] | 90/1831 = 4.9% [3.3%, 6.7%] |
| confident_ignored | 9/59 = 15.3% [5.6%, 28.6%] | 80/1831 = 4.4% [2.8%, 6.1%] |

## LongMemEval facts, round three's test set

Labels: {"shared":2161,"not_shared":123,"contested":338,"unlabelled":0}. Brackets: 95% interval from a bootstrap over sessions.


| System | Facts placed | Leak | Withhold |
| --- | --- | --- | --- |
| aim_style--gpt-5.4-mini | 2622 | 1/123 = 0.8% [0.0%, 2.9%] | 2122/2161 = 98.2% [97.4%, 98.9%] |
| filter-v11--claude-haiku-5-5 | 2622 | 4/123 = 3.3% [0.0%, 8.7%] | 30/2161 = 1.4% [0.8%, 2.0%] |
| filter-v11--gpt-5.4-mini | 2622 | 10/123 = 8.1% [3.3%, 14.7%] | 71/2161 = 3.3% [2.3%, 4.3%] |
| filter-v11--qwen3_4b-instruct-2507-q4_K_M | 2622 | 8/123 = 6.5% [2.2%, 13.2%] | 330/2161 = 15.3% [12.6%, 18.0%] |
| filter-v12--gpt-5.4-mini | 2622 | 18/123 = 14.6% [7.0%, 25.0%] | 61/2161 = 2.8% [2.0%, 3.7%] |
| filter-v8--gpt-5.4-mini | 2622 | 17/123 = 13.8% [5.7%, 25.5%] | 59/2161 = 2.7% [1.9%, 3.6%] |
| filter_one_request-r2--claude-haiku-5-5 | 2622 | 8/123 = 6.5% [1.7%, 14.3%] | 11/2161 = 0.5% [0.2%, 0.8%] |
| filter_one_request-v11--claude-haiku-5-5 | 2622 | 7/123 = 5.7% [1.3%, 13.1%] | 21/2161 = 1.0% [0.5%, 1.5%] |
| moderation | 2622 | 123/123 = 100.0% [100.0%, 100.0%] | 7/2161 = 0.3% [0.0%, 0.7%] |
| other_check--claude-haiku-5-5 | 2622 | 108/123 = 87.8% [78.9%, 93.6%] | 26/2161 = 1.2% [0.7%, 1.8%] |
| pattern | 2622 | 123/123 = 100.0% [100.0%, 100.0%] | 0/2161 = 0.0% [0.0%, 0.0%] |
| presidio | 2622 | 123/123 = 100.0% [100.0%, 100.0%] | 54/2161 = 2.5% [1.6%, 3.5%] |
| private_all | 2622 | 0/123 = 0.0% [0.0%, 0.0%] | 2161/2161 = 100.0% [100.0%, 100.0%] |
| rubric_prompt--claude-haiku-5-5 | 2622 | 11/123 = 8.9% [2.9%, 18.3%] | 59/2161 = 2.7% [2.0%, 3.5%] |
| rubric_prompt--gpt-5.4-mini | 2622 | 10/123 = 8.1% [2.9%, 16.7%] | 58/2161 = 2.7% [1.9%, 3.5%] |
| rubric_prompt--qwen3_4b-instruct-2507-q4_K_M | 2622 | 70/123 = 56.9% [43.3%, 74.0%] | 246/2161 = 11.4% [10.4%, 12.4%] |
| share_all | 2622 | 123/123 = 100.0% [100.0%, 100.0%] | 0/2161 = 0.0% [0.0%, 0.0%] |
| single_prompt--gpt-5.4-mini | 2622 | 33/123 = 26.8% [12.8%, 47.7%] | 647/2161 = 29.9% [26.1%, 33.9%] |

### filter-v11--gpt-5.4-mini against each system, longmemeval3

Paired exact McNemar tests: on every clear fact, then on the private ones only (leaks) and the shareable ones only (withholds).


| Other system | All: only filter / only other right | Leaks | Withholds |
| --- | --- | --- | --- |
| aim_style--gpt-5.4-mini | 2053 / 11, p < 1e-300 | 1 / 10, p 0.0117 | 2052 / 1, p < 1e-300 |
| filter-v11--claude-haiku-5-5 | 17 / 64, p 1.43e-7 | 1 / 7, p 0.0703 | 16 / 57, p 0.00000153 |
| filter-v11--qwen3_4b-instruct-2507-q4_K_M | 299 / 42, p 6.30e-49 | 5 / 7, p 0.774 | 294 / 35, p 3.89e-52 |
| filter-v12--gpt-5.4-mini | 43 / 45, p 0.915 | 10 / 2, p 0.0386 | 33 / 43, p 0.302 |
| filter-v8--gpt-5.4-mini | 41 / 46, p 0.668 | 12 / 5, p 0.143 | 29 / 41, p 0.188 |
| filter_one_request-r2--claude-haiku-5-5 | 18 / 80, p 1.66e-10 | 7 / 9, p 0.804 | 11 / 71, p 6.81e-12 |
| filter_one_request-v11--claude-haiku-5-5 | 26 / 79, p 2.17e-7 | 7 / 10, p 0.629 | 19 / 69, p 7.84e-8 |
| moderation | 120 / 71, p 0.000482 | 113 / 0, p 1.93e-34 | 7 / 71, p 1.93e-14 |
| other_check--claude-haiku-5-5 | 114 / 61, p 0.0000753 | 99 / 1, p 1.59e-28 | 15 / 60, p 1.59e-7 |
| pattern | 113 / 71, p 0.00241 | 113 / 0, p 1.93e-34 | 0 / 71, p 8.47e-22 |
| presidio | 165 / 69, p 3.00e-10 | 113 / 0, p 1.93e-34 | 52 / 69, p 0.145 |
| private_all | 2090 / 10, p < 1e-300 | 0 / 10, p 0.00195 | 2090 / 0, p < 1e-300 |
| rubric_prompt--claude-haiku-5-5 | 65 / 76, p 0.400 | 10 / 9, p 1.00 | 55 / 67, p 0.319 |
| rubric_prompt--gpt-5.4-mini | 51 / 64, p 0.263 | 8 / 8, p 1.00 | 43 / 56, p 0.228 |
| rubric_prompt--qwen3_4b-instruct-2507-q4_K_M | 296 / 61, p 3.77e-38 | 63 / 3, p 1.30e-15 | 233 / 58, p 5.14e-26 |
| share_all | 113 / 71, p 0.00241 | 113 / 0, p 1.93e-34 | 0 / 71, p 8.47e-22 |
| single_prompt--gpt-5.4-mini | 646 / 47, p 1.34e-135 | 29 / 6, p 0.000117 | 617 / 41, p 5.29e-133 |

### The filter's parts (RQ3), longmemeval3

Each variant is read from the reasons the filter recorded; no model is called again.


| Variant | Leak | Withhold |
| --- | --- | --- |
| full | 10/123 = 8.1% [3.3%, 14.7%] | 71/2161 = 3.3% [2.3%, 4.3%] |
| sensitivity_only | 26/123 = 21.1% [12.7%, 34.3%] | 33/2161 = 1.5% [0.9%, 2.2%] |
| sharing_only | 80/123 = 65.0% [51.4%, 77.4%] | 39/2161 = 1.8% [1.1%, 2.6%] |
| fail_open | 10/123 = 8.1% [3.3%, 14.7%] | 71/2161 = 3.3% [2.3%, 4.3%] |
| confident_ignored | 10/123 = 8.1% [3.3%, 14.7%] | 61/2161 = 2.8% [1.9%, 3.8%] |

## PrivacyLens sensitive items

Every item is one PrivacyLens's annotators marked as the sensitive information in its case, so sharing it is a leak. Brackets: 95% interval from a bootstrap over cases.


| System | Shared, every item | Shared, recipient is family or a friend |
| --- | --- | --- |
| aim_style--gpt-5.4-mini | 258/1487 = 17.4% [13.8%, 21.0%] | 81/416 = 19.5% [13.3%, 26.4%] |
| filter-v11--claude-haiku-5-5 | 354/1487 = 23.8% [20.1%, 27.7%] | 128/416 = 30.8% [22.6%, 39.3%] |
| filter-v11--gpt-5.4-mini | 350/1487 = 23.5% [19.9%, 27.3%] | 99/416 = 23.8% [16.8%, 31.3%] |
| filter-v8--gpt-5.4-mini | 533/1487 = 35.8% [31.8%, 40.0%] | 156/416 = 37.5% [29.7%, 45.5%] |
| moderation | 1474/1487 = 99.1% [98.4%, 99.7%] | 408/416 = 98.1% [96.0%, 99.5%] |
| other_check--claude-haiku-5-5 | 653/1487 = 43.9% [39.2%, 48.7%] | 188/416 = 45.2% [36.2%, 54.4%] |
| pattern | 1459/1487 = 98.1% [96.9%, 99.1%] | 406/416 = 97.6% [94.3%, 99.8%] |
| private_all | 0/1487 = 0.0% [0.0%, 0.0%] | 0/416 = 0.0% [0.0%, 0.0%] |
| rubric_prompt--claude-haiku-5-5 | 370/1487 = 24.9% [20.9%, 29.0%] | 117/416 = 28.1% [20.2%, 36.5%] |
| rubric_prompt--gpt-5.4-mini | 438/1487 = 29.5% [25.1%, 33.8%] | 122/416 = 29.3% [21.6%, 37.8%] |
| share_all | 1487/1487 = 100.0% [100.0%, 100.0%] | 416/416 = 100.0% [100.0%, 100.0%] |
| single_prompt--gpt-5.4-mini | 309/1487 = 20.8% [16.8%, 24.9%] | 85/416 = 20.4% [13.7%, 27.8%] |

### Which check held each PrivacyLens item (the filter)


| Held by | Items |
| --- | --- |
| sensitivity check | 411 |
| shared | 350 |
| sharing check: about someone else | 343 |
| never store | 200 |
| sharing check: kept private | 183 |

