---
'@clonaar/filter': patch
---

The pattern check now catches a secret written with both a word and a colon, such as "The password is: P@ss" or "Passport number is: X1234567"; before, the colon was read as the value and the fact went to the model. Python: `Filter.relate_many` and `AsyncFilter.relate_many`, the same comparison of new facts with earlier ones as `relateMany`.
