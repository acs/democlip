# DemoClip — start here

Before exploring the code, load the **Project overview** skill: what the app is,
the flow it is built around, the runtime objects and their lifetimes, where each
kind of code lives, and which document owns which fact. Then **docs/GLOSSARY.md** — the
words, and the words we do not use.

- **Finding code:** prefer the **codebase-memory MCP** (`search_graph`,
  `trace_path`, `get_code_snippet`, `query_graph`, `get_architecture`) over grep
  for anything structural. The project is not indexed by default — run
  `index_repository` once (mode `fast` browses fine) if you want it.
- **Making a change:** the **Project workflow** skill — a branch starts from the
  remote `main` (`origin/main`), one change per pull request, and CI owns the
  version, so never bump `package.json` by hand — and the
  **Verification** skill: a rule in `src/domain/` is proved by a unit test, and
  anything drawn, played or encoded needs a browser harness.
- **The demo videos:** the **Demo video** skill — the flows under `demos/` that
  **flowclip** (`@democlip/flowclip`) turns into DemoClip's own videos, the short
  authoring loop (walk → record → finish), the flow DSL, the controls a flow cannot
  press, and the traps. `demos/README.md` owns the commands; flowclip's README owns
  the DSL.
- **The logo and the name:** the **Branding** skill — the mark is an image and the
  name is live text, so the app sets its font; the colours come from `logo.svg`,
  and the files that carry the text banner are only for places with no CSS.
- **The interface's style:** the **Visual style** skill — one CSS-variable token set
  in `web/styles.css` (a control is the scene colour, never white; one rounded
  rectangle for every control, the record button's circle and a colour swatch's dot
  the two exceptions; a tone as ink and border, not a fill), with the map in
  `docs/STYLE.md`.
- **The interface's layout:** the **UI strategy** skill — how the interface behaves as
  the room changes (a phone, a tablet, a desktop), written down in
  `docs/UI-STRATEGY.md` as the single source: the three axes, the named rooms, the
  floors that never give, and the order space is given up in.
- **Understanding the domain:** the **Domain ontology** skill — the problem domain
  (the reality: actors, goals, processes, channels, constraints) and the solution
  domain (how the app models it), the rules that hold, and the traceability to the
  code — in `docs/ontology/`, kept in step by `npm run ontology:check`.
