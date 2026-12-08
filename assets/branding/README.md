# LoopFactory brand assets

[Repository](../../README.md) · [中文](../../README.zh-CN.md) · [Visual inventory](preview.html)

![LoopFactory](readme.svg)

The product mark combines the Xpert family's open terminal frame with an **`∞` loop whose left-hand strokes form the `>` coding prompt**. Three transparent breaks separate the prompt from the curved loop at the upper-left, lower-left and central joins, while retaining a single overall silhouette. The frame and prompt use deep navy on light surfaces and white on dark surfaces; the rest of the loop transitions from blue to teal. The mark has a transparent background. This product identity is separate from the simple role icons and the illustrated Assistant portraits.

![LoopFactory product mark](mark-preview.svg)

Assistant avatars are a family of illustrated people inspired by the original Software Delivery portraits. Every Assistant role has its own person, hairstyle and outfit. Role icons are independent line symbols with transparent backgrounds: no surrounding loop, badge or colored tile. The banner retains the **review → code** feedback arrow to express iteration in the workflow itself.

| Asset | Use |
| --- | --- |
| [mark.svg](mark.svg) | 256 × 256 transparent product mark, navy terminal and blue/teal loop |
| [mark-dark.svg](mark-dark.svg) | White terminal and blue/teal loop for dark surfaces |
| [mark-mono.svg](mark-mono.svg) | Product symbol that inherits `currentColor` |
| [mark-preview.svg](mark-preview.svg) | Product mark on light and dark presentation backgrounds |
| [readme.svg](readme.svg) | Repository banner, 1200 × 416, with a review-to-code feedback loop |
| [readme.zh-CN.svg](readme.zh-CN.svg) | Chinese banner for the Chinese README; same layout and feedback loop |
| `avatars/*.png` | 15 distinct Assistant portraits, 256 × 256, transparent PNG |
| `icons/*.svg` | 24 × 24 View, middleware and marketplace symbols; inherit `currentColor` |
| [preview.html](preview.html) | Offline inventory of portraits and icons on light/dark surfaces |
| [avatar-prompts.json](avatar-prompts.json) | Exact shared generation prompt, individual role prompts and style references |

Use portraits for Assistants and symbols for Views, navigation, middleware and marketplace entries. Role icons inherit the host foreground and have no background fill. The `factory` icon also inherits the foreground for its terminal frame and prompt, while retaining the loop's blue/teal gradient. Use the monochrome product mark when only one ink is available. Keep visible labels or accessible names for icon-only controls. Standard action icons such as cancel, refresh and pagination retain their usual meanings.

## Role identities

| Plugin | Distinct portrait keys |
| --- | --- |
| LoopFactory | `factory` |
| Coding Project | `project-delivery`, `file-coordinator`, `package-entry`, `package-developer`, `package-verifier`, `package-delivery` |
| Code Review | `review-assistant`, `review-correctness`, `review-security`, `review-verifier`, `review-entry` |
| Software Delivery | `software-coordinator`, `software-developer`, `software-reviewer` |

Runtime/account management provides Views, not an Assistant role, and uses the `runtime` / `accounts` symbols. The same person appears in each role's contribution metadata, DSL team and primary Agent node; distinct roles never share a portrait.

## Maintain

The icon source, package mapping and banner live in [`tools/brand.mjs`](../../tools/brand.mjs). Portraits were generated individually with the built-in **image_gen** tool from the prompts in [avatar-prompts.json](avatar-prompts.json), using the three retained Software Delivery images as style references. The selected outputs were resized to 256 px for embedding; their alpha channels are preserved. No image service or external asset request is needed at runtime.

```sh
corepack pnpm brand:generate
corepack pnpm brand:check
```

The generator embeds PNG data URLs into each plugin's static `src/brand.ts` and the marked Code Review YAML block. It also writes the SVG symbols and inventory HTML. Each package carries only its own portraits and symbols and remains independently installable. Checks reject missing or byte-identical portraits and stale generated files. To change an image, replace its PNG and regenerate; do not edit the embedded base64.

View manifests and navigation menus share the same icon. These are source defaults: already-published Assistants keep their saved appearance until updated through the platform. Generating assets alone does not change installed plugins or database records.

## Assistant titles

Assistant display titles omit the LoopFactory prefix; stable names and template keys retain their existing identities. All 15 templates expose `en_US` and `zh_Hans` title variants through the public `XpertTemplateCatalogProvider` contract. The selected variant writes the same translated string into the DSL team and primary Agent title. Chinese is the default; explicit English selection returns English titles. This localizes titles only, not prompts or the entire Assistant content.

Installed Assistants store a single `title`: switching the UI language does not automatically rename them. The old `titleCN` field is deprecated and is not used for new translations. Changing an installed title requires an appearance/draft update. The shared catalog source is [`tools/templates/assistant-title-catalog.ts`](../../tools/templates/assistant-title-catalog.ts); `brand:generate` copies it into each independently installable plugin.

New brand assets follow the repository's [MIT license](../../LICENSE). Imported code and original Software Delivery reference images keep their existing licenses; see [NOTICE](../../NOTICE.md).
