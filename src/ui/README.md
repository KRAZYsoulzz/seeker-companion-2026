# Seeker glass kit (`glass.tsx`)

Liquid-glass look for Seeker Companion on iOS, Android and web:
`GlassPanel` (card / sheet / button / bar / lens / accent), `GlassTouchable` (springy press),
`GlassBackdrop` (ambient light behind the glass), `GlassSolid` (opaque, used while capturing shared images).

Inspired by [Liquid Glass UI](https://liquidglass.onemorethink.dev/) (MIT). That library is DOM + WebGL2 + Tailwind,
which cannot run inside React Native views, so this is a native-friendly re-creation (blur + tint + specular rim),
not a port of its shader.

- Reduce motion -> no springs. Reduce transparency (iOS / web) -> solid panels.
- `expo-blur` is loaded defensively; a binary built without it falls back to the tint (no crash).
- Dense forms, tables and list rows stay plain on purpose (sun readability).

Rollback point: git tag `pre-liquid-glass-2026-12-10` (= master 373b5d8).
