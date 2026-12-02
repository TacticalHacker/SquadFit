# Contract change: GymViewSchema (`packages/shared/src/contracts/gym.ts`)

Additive. Old API → `[]` through the default.

```ts
earlierDrafts: z.array(z.object({ date: DateSchema, sets: z.number().int().positive() })).default([])
```

No other request or response changes. `PUT /workouts/gym/entries/{date}/{exerciseId}` already accepts `completed: false` sets. Server totals change per research R1.
