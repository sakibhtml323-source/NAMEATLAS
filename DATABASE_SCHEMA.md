# Schema

## Unique name record (catalog)
```json
{
  "id": "string",
  "name": "string",
  "normalized": "string",
  "gender": "boy|girl|unisex",
  "meaning": "string|null",
  "origin": "string|null",
  "sources": ["ssa", "insee", "..."],
  "license": "string",
  "verification_status": "frequency_or_list_only|curated_etymology",
  "ssa_count": "number|null"
}
```

## Statistical observation file
```json
{
  "year": 2020,
  "source": "ssa|insee",
  "license": "string",
  "n": 31550,
  "rows": [["Name", "M|F", count], ...]
}
```
