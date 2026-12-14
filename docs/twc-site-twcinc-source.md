# TWC team site: TWCinc source notes (ClickUp z8uq9mte7t)

The TWC team site look (home, About, Why TWC, Help) is adapted from the TWC Inc site. Read-only sources, nothing pasted unchanged, no runtime dependency:

- Templates: `/Users/edgeronilla/Dev/twcinc/app/business_sites/templates/business_sites/twc_website/main_site/{base.html,home.html,about.html,contact.html,help/}` (section order, presentation, About mission and founders text, Why TWC comparison idea).
- Styles: `/Users/edgeronilla/Dev/twcinc/app/static/business_sites/twc_website/main_site/css/main.css` (palette and section looks, rewritten as `apps/storefronts/public/assets/sante/css/twc.css`).
- Images copied and converted to webp: `.../main_site/img/{slide-1-platform,twc-about-photo,twc-why-photo,ed-geronilla,kent-buhawe,jimsimon-cerdina,elijah-imbing,jaymie-sarthou}.jpg`.
- Logos: Coach Ed's files in the backend repo `docs/session-state/packets/twc-team-site/logos/` (secondary and primary), white background removed and recoloured for the navy header.

All texts are rewritten for a team of independent Santé distributors. The price is read from the Membership Pack read, never written in the pages. Pack inclusions are the lines of `src/views/sante/pack-landing.ts`.
