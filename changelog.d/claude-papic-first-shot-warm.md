### Fixed
- **Papic guest camera: the first photo is as quick as the rest.** Once the viewfinder is live and the page is idle, the
  develop worker starts, the person-outline model runs once on a blank frame, and on a face-tagging event the face
  detector runs once on a blank frame — so the first shutter press no longer builds them on the page's thread (owner,
  13 Dec 2026: "the first photo seems to have the most issues"). No real frame is read before a photo is taken.

SPEC IMPACT: None
