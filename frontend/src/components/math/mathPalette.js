// The maths palette (question bank / paper making): groups of buttons, shared by the quick
// toolbar (writes into the text box) and the formula editor (writes into the visual editor).
// tex: LaTeX with #0 = the main slot (the selected text goes there) and #1, #2 … = more slots;
// fills: what each slot gets in the text box when nothing is selected (#0's fill is selected
// after the insert, so the teacher types over it). char: a plain character typed into the text
// box outside a formula (π instead of $\pi$).
const sym = (tex, char) => ({ tex, char, fills: [] })
const tpl = (tex, fills, title) => ({ tex, fills, title })

export const MATH_GROUPS = [
  {
    key: 'basic', label: 'Basic',
    items: [
      tpl('\\frac{#0}{#1}', ['a', 'b'], 'Fraction'),
      tpl('#0\\frac{#1}{#2}', ['2', '1', '3'], 'Mixed fraction'),
      tpl('\\sqrt{#0}', ['x'], 'Square root'),
      tpl('\\sqrt[3]{#0}', ['x'], 'Cube root'),
      tpl('\\sqrt[#1]{#0}', ['x', 'n'], 'n-th root'),
      tpl('{#0}^{2}', ['x'], 'Square'),
      tpl('{#0}^{3}', ['x'], 'Cube'),
      tpl('{#0}^{#1}', ['x', 'n'], 'Power'),
      tpl('{#0}_{#1}', ['x', '1'], 'Subscript'),
      tpl('\\left(#0\\right)', ['x'], 'Brackets'),
      tpl('\\left|#0\\right|', ['x'], 'Absolute value'),
      sym('\\pm', '±'), sym('\\times', '×'), sym('\\div', '÷'), sym('\\cdot', '·'),
      sym('\\neq', '≠'), sym('\\approx', '≈'), sym('\\leq', '≤'), sym('\\geq', '≥'),
      sym('\\infty', '∞'), sym('\\%', '%'), sym('^{\\circ}', '°'),
    ],
  },
  {
    key: 'algebra', label: 'Algebra',
    items: [
      tpl('\\log #0', ['x'], 'Log'),
      tpl('\\log_{#1} #0', ['x', 'b'], 'Log base b'),
      tpl('\\ln #0', ['x'], 'Natural log'),
      tpl('e^{#0}', ['x'], 'e to the power'),
      tpl('\\bar{#0}', ['x'], 'Bar (mean)'),
      tpl('#0!', ['n'], 'Factorial'),
      tpl('\\binom{#0}{#1}', ['n', 'r'], 'Combination'),
      tpl('{}^{#0}P_{#1}', ['n', 'r'], 'Permutation'),
      tpl('\\begin{cases} #0 \\\\ #1 \\end{cases}', ['x + y = 5', 'x - y = 1'], 'Two equations'),
      tpl('\\begin{bmatrix} #0 & #1 \\\\ #2 & #3 \\end{bmatrix}', ['a', 'b', 'c', 'd'], 'Matrix 2 × 2'),
      tpl('\\begin{bmatrix} #0 & b & c \\\\ d & e & f \\\\ g & h & i \\end{bmatrix}', ['a'], 'Matrix 3 × 3'),
      tpl('\\begin{vmatrix} #0 & #1 \\\\ #2 & #3 \\end{vmatrix}', ['a', 'b', 'c', 'd'], 'Determinant'),
      tpl('\\sum_{#1}^{#2} #0', ['x_i', 'i=1', 'n'], 'Sum'),
      tpl('\\prod_{#1}^{#2} #0', ['x_i', 'i=1', 'n'], 'Product'),
      tpl('#0 = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}', ['x'], 'Quadratic formula'),
      sym('\\propto', '∝'), sym('\\equiv', '≡'),
    ],
  },
  {
    key: 'geometry', label: 'Geometry',
    items: [
      tpl('\\angle #0', ['ABC'], 'Angle'),
      tpl('\\triangle #0', ['ABC'], 'Triangle'),
      tpl('\\overline{#0}', ['AB'], 'Line segment'),
      tpl('\\overleftrightarrow{#0}', ['AB'], 'Line'),
      tpl('\\overrightarrow{#0}', ['AB'], 'Ray / vector'),
      tpl('\\vec{#0}', ['a'], 'Vector'),
      tpl('\\overset{\\frown}{#0}', ['AB'], 'Arc'),
      tpl('#0^{\\circ}', ['90'], 'Degrees'),
      sym('\\perp', '⊥'), sym('\\parallel', '∥'), sym('\\cong', '≅'), sym('\\sim', '∼'),
      sym('\\pi', 'π'), sym('\\odot', '⊙'), sym('\\square', '□'), sym('\\angle', '∠'), sym('\\triangle', '△'),
    ],
  },
  {
    key: 'trig', label: 'Trigonometry',
    items: [
      tpl('\\sin #0', ['\\theta'], 'sin'), tpl('\\cos #0', ['\\theta'], 'cos'), tpl('\\tan #0', ['\\theta'], 'tan'),
      tpl('\\cot #0', ['\\theta'], 'cot'), tpl('\\sec #0', ['\\theta'], 'sec'), tpl('\\csc #0', ['\\theta'], 'cosec'),
      tpl('\\sin^{2} #0', ['\\theta'], 'sin squared'), tpl('\\cos^{2} #0', ['\\theta'], 'cos squared'),
      tpl('\\sin^{-1} #0', ['x'], 'Inverse sin'), tpl('\\cos^{-1} #0', ['x'], 'Inverse cos'), tpl('\\tan^{-1} #0', ['x'], 'Inverse tan'),
      sym('\\theta', 'θ'), sym('\\alpha', 'α'), sym('\\beta', 'β'), sym('\\phi', 'φ'), sym('^{\\circ}', '°'), sym('\\pi', 'π'),
    ],
  },
  {
    key: 'calculus', label: 'Calculus',
    items: [
      tpl('\\lim_{#1} #0', ['f(x)', 'x \\to 0'], 'Limit'),
      tpl('\\frac{d}{dx}\\left(#0\\right)', ['f(x)'], 'Derivative'),
      tpl('\\frac{d#0}{dx}', ['y'], 'dy/dx'),
      tpl("#0'(x)", ['f'], 'f′(x)'),
      tpl('\\frac{\\partial #0}{\\partial x}', ['f'], 'Partial derivative'),
      tpl('\\int #0 \\, dx', ['f(x)'], 'Integral'),
      tpl('\\int_{#1}^{#2} #0 \\, dx', ['f(x)', 'a', 'b'], 'Definite integral'),
      tpl('\\left[#0\\right]_{#1}^{#2}', ['F(x)', 'a', 'b'], 'Evaluate between'),
      sym('\\Delta', 'Δ'), sym('\\partial', '∂'), sym('\\infty', '∞'), sym('\\to', '→'),
    ],
  },
  {
    key: 'sets', label: 'Sets & logic',
    items: [
      tpl('\\{#0\\}', ['a, b, c'], 'Set'),
      tpl('\\{x \\mid #0\\}', ['x > 0'], 'Set builder'),
      sym('\\in', '∈'), sym('\\notin', '∉'), sym('\\subset', '⊂'), sym('\\subseteq', '⊆'), sym('\\cup', '∪'), sym('\\cap', '∩'),
      sym('\\emptyset', '∅'), sym("A'", "A′"), sym('\\mathbb{N}', 'ℕ'), sym('\\mathbb{Z}', 'ℤ'), sym('\\mathbb{Q}', 'ℚ'), sym('\\mathbb{R}', 'ℝ'),
      sym('\\forall', '∀'), sym('\\exists', '∃'), sym('\\Rightarrow', '⇒'), sym('\\Leftrightarrow', '⇔'),
      sym('\\therefore', '∴'), sym('\\because', '∵'), sym('\\neg', '¬'), sym('\\wedge', '∧'), sym('\\vee', '∨'),
    ],
  },
  {
    key: 'greek', label: 'Greek',
    items: Object.entries({
      alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', theta: 'θ', lambda: 'λ', mu: 'μ', pi: 'π', rho: 'ρ', sigma: 'σ',
      tau: 'τ', phi: 'φ', omega: 'ω', Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Sigma: 'Σ', Phi: 'Φ', Omega: 'Ω',
    }).map(([n, c]) => sym(`\\${n}`, c)),
  },
  {
    key: 'chemistry', label: 'Chemistry', textOnly: true,
    items: [
      tpl('\\ce{#0}', ['H2O'], 'Formula (numbers go down by themselves)'),
      tpl('\\ce{#0}', ['2H2 + O2 -> 2H2O'], 'Reaction'),
      tpl('\\ce{#0}', ['N2 + 3H2 <=> 2NH3'], 'Equilibrium'),
      tpl('\\ce{#0}', ['SO4^2-'], 'Ion'),
      tpl('\\ce{#0}', ['CaCO3 ->[\\Delta] CaO + CO2'], 'Reaction with heat'),
      tpl('\\ce{#0}', ['Zn + 2HCl -> ZnCl2 + H2 ^'], 'Gas given off'),
      tpl('\\ce{#0}', ['AgNO3 + NaCl -> AgCl v + NaNO3'], 'Precipitate'),
    ],
  },
]

const fillSlots = (text, item) => text.replace(/#([1-9])/g, (_, k) => item.fills[Number(k)] ?? 'x')
// the template with every slot filled (button faces)
export const filledTex = (item) => fillSlots(item.tex.replace(/#0/g, item.fills[0] ?? 'x'), item)
// for the text box: the LaTeX before the main slot, the main slot's fill, the LaTeX after it
export const textParts = (item) => {
  const at = item.tex.indexOf('#0')
  if (at < 0) return { left: item.tex, fill: '', right: '' }
  return { left: fillSlots(item.tex.slice(0, at), item), fill: item.fills[0] ?? 'x', right: fillSlots(item.tex.slice(at + 2), item) }
}
// for the visual editor: #0 = the selection, other slots = empty boxes to type in
export const editorTex = (item) => item.tex.replace(/#[1-9]/g, '#?')
export const itemKey = (item) => `${item.tex}|${item.fills.join(',')}`
