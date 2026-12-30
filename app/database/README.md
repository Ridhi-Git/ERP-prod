# Database

Everything that reads or keeps data, one folder per module. Nothing here writes to the ERP.

| File in `masters/` | What it does |
|---|---|
| `liveData.ts` | Reads the SKU, recipe and fabric lists from the ERP's database |
| `vendorCopy.ts`, `printerCopy.ts` | Read the private vendor and printer copies on this PC |
| `sharedCopy.ts` | Reads the lists packed inside a shared copy |
| `masterCache.ts` | Keeps lists and typed changes in this browser's own storage, not in the ERP |

Never rename the browser store or a stored field in one go: people's kept changes would be lost.
