## 2026-12-09 · docs(drawing): dress code looks that twirl (plan only)

Owner, 9 Dec: "is it possible that we display an animation of their dress code doing the twirl or the spin effect? So that will be the new outfit look of the different avatars for each dress code." A Fable drawing and plan in `build-sessions/dress-code-twirl-2026-12-09/` (`index.html`, script-free, light and dark; `PLAN.md`). No product code.

- **The look:** each dress code figure becomes the gown maker's 3D figure in its role's shape and the couple's colours. It turns once when first seen and again on a tap. Women and girls twirl; men and boys spin.
- **The delivery, recommended:** one small clip per look, made once on our side, coloured on the guest's phone the way `RoleFigure` colours today's drawing. No 3D on the guest's phone, no per-event render, no migration, no new round trip.
- **Measured:** live 3D would cost a guest about 0.9 MB before the first twirl (394 KB gzip of code, a 465 KB gzip body file). The clip size (about 60 KB) is an estimate; build step 1 measures it.
- **Said plainly:** the gown maker has no man. His spin needs a standing man made first (step 2), with its own owner gate.

SPEC IMPACT: None yet. A drawing awaiting the owner's OK; the DECISION_LOG row is written when he answers.
