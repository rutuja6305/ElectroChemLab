# AGENTS.md - Multi-Page Galvanic Cell & Nernst Equation Web App

## 1. Project Overview
- **Goal:** Build a clean, multi-page (3-page) interactive web application for first-year Engineering Chemistry students to simulate Galvanic (Voltaic) cells, study Nernst equation theory, and explore industrial battery/corrosion applications.
- **Target Audience:** First-year engineering students and chemistry professors evaluating lab/theory web projects.
- **Tech Stack:** Pure Vanilla HTML5, CSS3, and ES6+ JavaScript. Zero external npm packages, build steps, or heavy frameworks so the site runs directly in any browser and deploys effortlessly on GitHub Pages.

## 2. Multi-Page File Architecture
Keep the project organized into **3 HTML pages**, **1 shared stylesheet**, and **1 modular JavaScript file** in the root directory:

- `index.html` (**Page 1: Interactive Simulator**) — The main workspace featuring the electrode controls, concentration sliders, temperature input, preset buttons, animated SVG Galvanic cell diagram, and real-time Nernst calculation readout.
- `theory.html` (**Page 2: Electrochemistry Theory & Reference**) — Dedicated page covering step-by-step Nernst equation derivation, salt bridge ion-migration mechanics, standard reduction potential ($E^\circ$) reference table, and spontaneity criteria ($\Delta G$ vs. $E_{\text{cell}}$).
- `applications.html` (**Page 3: Engineering Applications & Quiz**) — Real-world engineering case studies (Lithium-ion EV batteries, Hydrogen fuel cells, and Sacrificial Anode cathodic protection for pipelines/ships) plus a 5-question interactive self-test quiz with instant scoring.
- `style.css` — Shared stylesheet across all 3 pages using CSS custom properties, Flexbox/Grid layouts, a persistent top navigation bar with active-page highlighting, responsive cards, and CSS `@keyframes` for electron flow animation.
- `script.js` — Clean, defensive JS that checks which page is currently loaded (`document.body.dataset.page`) before running page-specific logic (so there are zero `null` DOM errors across pages).

## 3. Shared Navigation Bar (Must Be Identical Across All 3 Pages)
Include a sticky top `<nav>` bar in `index.html`, `theory.html`, and `applications.html`:
- **Brand Logo/Title:** `ElectroChemLab` (links to `index.html`)
- **Nav Links:**
  1. `Simulator` (`index.html`)
  2. `Theory & Tables` (`theory.html`)
  3. `Applications & Quiz` (`applications.html`)
- Highlight the current page link with an `.active` class.

## 4. Electrochemistry Domain Rules & Formulas (`index.html` Simulator)
The agent MUST implement exact textbook electrochemistry logic:

### Standard Reduction Potentials ($E^\circ_{\text{red}}$ at $298.15\text{ K}$, $1\text{ M}$, $1\text{ atm}$)
Include at least these electrodes in `script.js`:
- **Lithium ($\text{Li}^+ / \text{Li}$):** $E^\circ = -3.04\text{ V}$, $n = 1$, solution color `#e0f2fe`
- **Magnesium ($\text{Mg}^{2+} / \text{Mg}$):** $E^\circ = -2.37\text{ V}$, $n = 2$, solution color `#f1f5f9`
- **Aluminum ($\text{Al}^{3+} / \text{Al}$):** $E^\circ = -1.66\text{ V}$, $n = 3$, solution color `#f8fafc`
- **Zinc ($\text{Zn}^{2+} / \text{Zn}$):** $E^\circ = -0.76\text{ V}$, $n = 2$, solution color `#e2e8f0`
- **Iron ($\text{Fe}^{2+} / \text{Fe}$):** $E^\circ = -0.44\text{ V}$, $n = 2$, solution color `#dcfce7`
- **Copper ($\text{Cu}^{2+} / \text{Cu}$):** $E^\circ = +0.34\text{ V}$, $n = 2$, solution color `#bae6fd`
- **Silver ($\text{Ag}^+ / \text{Ag}$):** $E^\circ = +0.80\text{ V}$, $n = 1$, solution color `#f3f4f6`

### Exact Mathematical Equations
1. **Standard Cell Potential:**
   $$E^\circ_{\text{cell}} = E^\circ_{\text{cathode}} - E^\circ_{\text{anode}}$$
2. **Balanced Electron Transfer ($n$):**
   $$n = \text{lcm}(n_{\text{anode}}, n_{\text{cathode}})$$
3. **Reaction Quotient ($Q$):**
   $$Q = \frac{[\text{Anode Ion}]^{n / n_{\text{anode}}}}{[\text{Cathode Ion}]^{n / n_{\text{cathode}}}}$$
4. **Nernst Equation (Adjustable Temperature $T$ in Kelvin, default $298.15\text{ K}$):**
   $$E_{\text{cell}} = E^\circ_{\text{cell}} - \frac{RT}{nF} \ln(Q)$$
   Where $R = 8.314\text{ J/(mol}\cdot\text{K)}$ and $F = 96485\text{ C/mol}$.
5. **Gibbs Free Energy ($\Delta G$):**
   $$\Delta G = -n F E_{\text{cell}} \quad (\text{display in kJ/mol})$$
   - If $E_{\text{cell}} > 0$ ($\Delta G < 0$): Green badge **"Spontaneous (Galvanic)"**.
   - If $E_{\text{cell}} \le 0$ ($\Delta G \ge 0$): Red/amber badge **"Non-Spontaneous (Electrolytic / Dead Cell)"**.

## 5. Page-Specific UI & Functional Requirements

### Page 1: `index.html` (Simulator)
- **Controls:** Left and Right Half-Cell metal dropdowns, Molarity sliders (`0.001 M` to `2.000 M`), Temperature input (`273 K` to `373 K`), and 1-click presets (*Daniell Cell Zn–Cu*, *High-Voltage Li–Ag*, *Cu–Cu Concentration Cell*).
- **Dynamic SVG Diagram:** Two glass beakers, metal strips, U-tube salt bridge ($\text{KCl}$), connecting wire, digital voltmeter, and animated glowing electrons flowing from the true Anode to the true Cathode. Automatically reverse electron animation and swap `ANODE (-)` / `CATHODE (+)` badges if the user picks a higher-potential metal on the left.

### Page 2: `theory.html` (Theory & Reference)
- Clean cards explaining Oxidation vs. Reduction, Salt Bridge role, and the step-by-step Nernst Equation derivation.
- Searchable or clean HTML reference table listing all 7 metals, their half-reactions, $E^\circ$ values, and engineering notes.
- Footer navigation button: `"Next: Explore Engineering Applications →"` linking to `applications.html`.

### Page 3: `applications.html` (Applications & Self-Test Quiz)
- **3 Engineering Case Study Cards:**
  1. *Electric Vehicle Batteries* (Lithium-ion chemistry & high cell voltage).
  2. *Cathodic Protection* (Using Zinc/Magnesium sacrificial anodes to protect underground steel pipelines and ship hulls).
  3. *Hydrogen Fuel Cells* (Clean energy conversion).
- **Interactive 5-Question Engineering Quiz:** Multiple-choice questions on Nernst equation effects, anode/cathode identification, and spontaneity, with a `"Check Answers"` button that grades the score and explains each answer.

## 6. Coding Standards for AI Agent
- Write clean, readable, well-commented code suitable for a first-year engineering student to explain in a viva.
- Avoid inline `<script>` or `<style>` blocks inside HTML files; keep all styling in `style.css` and all logic in `script.js`.
- Ensure responsive design across desktop and mobile screens (`< 768px`).
