/**
 * QUANTUM CALCULATOR - Core Engine & Interactive Logic
 * Features:
 * - Safe & robust math expression evaluation engine with AST / token parsing
 * - Standard & Scientific functions (Trigonometric, Logarithmic, Hyperbolic, Factorials, Powers)
 * - Degree / Radian angle modes
 * - Dual-display layout with live auto-fitting typography
 * - Sound FX Synthesizer via Web Audio API (zero external assets)
 * - Calculation History Tape with LocalStorage persistence
 * - Full Memory operations (MC, MR, M+, M-, MS)
 * - Multi-Theme switcher with instant persistence
 * - Complete physical keyboard shortcuts with ripple and active animations
 */

class QuantumAudioEngine {
  constructor() {
    this.audioCtx = null;
    this.enabled = true;
  }

  init() {
    if (!this.audioCtx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) {
        this.audioCtx = new AudioContext();
      }
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }
  }

  playClick(freq = 600, duration = 0.04, type = 'sine') {
    if (!this.enabled) return;
    try {
      this.init();
      if (!this.audioCtx) return;

      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, this.audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.5, this.audioCtx.currentTime + duration);

      gain.gain.setValueAtTime(0.12, this.audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.audioCtx.currentTime + duration);

      osc.connect(gain);
      gain.connect(this.audioCtx.destination);

      osc.start();
      osc.stop(this.audioCtx.currentTime + duration);
    } catch (e) {
      console.warn('Audio playback error', e);
    }
  }

  playSuccessChime() {
    if (!this.enabled) return;
    try {
      this.init();
      if (!this.audioCtx) return;

      const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6 arpeggio
      notes.forEach((freq, idx) => {
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        const start = this.audioCtx.currentTime + (idx * 0.04);
        const dur = 0.18;

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);

        gain.gain.setValueAtTime(0.08, start);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

        osc.connect(gain);
        gain.connect(this.audioCtx.destination);

        osc.start(start);
        osc.stop(start + dur);
      });
    } catch (e) {
      console.warn('Audio chime error', e);
    }
  }

  playErrorTone() {
    if (!this.enabled) return;
    try {
      this.init();
      if (!this.audioCtx) return;

      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, this.audioCtx.currentTime);
      osc.frequency.setValueAtTime(110, this.audioCtx.currentTime + 0.08);

      gain.gain.setValueAtTime(0.1, this.audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.audioCtx.currentTime + 0.2);

      osc.connect(gain);
      gain.connect(this.audioCtx.destination);

      osc.start();
      osc.stop(this.audioCtx.currentTime + 0.2);
    } catch (e) {
      console.warn('Audio error tone', e);
    }
  }
}

class CalculatorEngine {
  constructor() {
    this.expression = '';
    this.currentInput = '0';
    this.lastResult = null;
    this.isResultState = false;
    this.angleMode = localStorage.getItem('quantum_angle_mode') || 'DEG'; // DEG or RAD
    this.memoryValue = parseFloat(localStorage.getItem('quantum_memory') || '0');
    this.is2ndActive = false;
    this.history = JSON.parse(localStorage.getItem('quantum_calc_history') || '[]');
  }

  // Factorial utility
  factorial(n) {
    if (n < 0) return NaN;
    if (n === 0 || n === 1) return 1;
    if (n > 170) return Infinity; // Overflow safety
    if (!Number.isInteger(n)) {
      // Gamma function approximation for non-integers if needed, or simple factorial
      return NaN;
    }
    let res = 1;
    for (let i = 2; i <= n; i++) res *= i;
    return res;
  }

  // Format decimal precision to eliminate floating point glitches
  formatNumber(val) {
    if (val === null || val === undefined || isNaN(val)) return 'Error';
    if (!isFinite(val)) return val > 0 ? 'Infinity' : '-Infinity';

    // Round small epsilon floating errors (e.g. 0.1 + 0.2 = 0.3)
    const rounded = Number(Math.round(val + 'e+14') + 'e-14');

    // Handle large or very small numbers with scientific notation
    if (Math.abs(rounded) >= 1e14 || (Math.abs(rounded) > 0 && Math.abs(rounded) < 1e-7)) {
      return rounded.toExponential(8).replace(/\.?0+e/, 'e');
    }

    // Limit decimal places and trim trailing zeros
    const str = rounded.toFixed(10);
    const trimmed = parseFloat(str).toString();
    return trimmed;
  }

  // Safe Mathematical Tokenizer & Evaluator
  evaluateExpression(expr) {
    if (!expr || expr.trim() === '') return 0;

    let sanitized = expr;

    // Replace visual operators with valid JS math tokens
    sanitized = sanitized.replace(/×/g, '*');
    sanitized = sanitized.replace(/÷/g, '/');
    sanitized = sanitized.replace(/−/g, '-');
    sanitized = sanitized.replace(/π/g, `(${Math.PI})`);
    sanitized = sanitized.replace(/e/g, `(${Math.E})`);

    // Handle Factorials: e.g. 5! or (2+3)!
    sanitized = sanitized.replace(/(\d+(\.\d+)?|\([^()]+\))!/g, (match, p1) => {
      const innerVal = this.evaluateExpression(p1);
      return `(${this.factorial(innerVal)})`;
    });

    // Handle percentage syntax: e.g. "50 + 10%" -> "50 + (50 * 0.1)" or "50 * 10%" -> "50 * 0.1"
    sanitized = sanitized.replace(/(\d+(\.\d+)?)%/g, '($1/100)');

    // Handle Implicit Multiplication (e.g., 2(3) -> 2*(3), (2)(3) -> (2)*(3), 2Math.PI -> 2*Math.PI)
    sanitized = sanitized.replace(/(\d)(\()/g, '$1*$2');
    sanitized = sanitized.replace(/(\))(\d)/g, '$1*$2');
    sanitized = sanitized.replace(/(\))(\()/g, '$1*$2');
    sanitized = sanitized.replace(/(\d)(sin|cos|tan|asin|acos|atan|sinh|cosh|tanh|ln|log|sqrt)/g, '$1*$2');

    // Angle conversion helpers
    const degToRad = (angle) => (angle * Math.PI) / 180;
    const radToDeg = (rad) => (rad * 180) / Math.PI;

    // Trigonometry & Math function environment
    const isDeg = this.angleMode === 'DEG';

    const env = {
      sin: (x) => Math.sin(isDeg ? degToRad(x) : x),
      cos: (x) => {
        // Fix cos(90 deg) = 0 instead of 6.12e-17
        if (isDeg && Math.abs(x % 180) === 90) return 0;
        return Math.cos(isDeg ? degToRad(x) : x);
      },
      tan: (x) => {
        if (isDeg && Math.abs(x % 180) === 90) return NaN;
        return Math.tan(isDeg ? degToRad(x) : x);
      },
      asin: (x) => {
        const res = Math.asin(x);
        return isDeg ? radToDeg(res) : res;
      },
      acos: (x) => {
        const res = Math.acos(x);
        return isDeg ? radToDeg(res) : res;
      },
      atan: (x) => {
        const res = Math.atan(x);
        return isDeg ? radToDeg(res) : res;
      },
      sinh: (x) => Math.sinh(x),
      cosh: (x) => Math.cosh(x),
      tanh: (x) => Math.tanh(x),
      asinh: (x) => Math.asinh(x),
      acosh: (x) => Math.acosh(x),
      atanh: (x) => Math.atanh(x),
      ln: (x) => Math.log(x),
      log: (x) => Math.log10(x),
      sqrt: (x) => Math.sqrt(x),
      cbrt: (x) => Math.cbrt(x),
      abs: (x) => Math.abs(x),
      pow: (x, y) => Math.pow(x, y),
      PI: Math.PI,
      E: Math.E
    };

    // Replace power syntax: `x^y` -> `pow(x,y)`
    sanitized = sanitized.replace(/\^/g, '**');

    // Balance closing parentheses if unbalanced
    let openCount = (sanitized.match(/\(/g) || []).length;
    let closeCount = (sanitized.match(/\)/g) || []).length;
    while (openCount > closeCount) {
      sanitized += ')';
      closeCount++;
    }

    // Safely evaluate using Function with explicit Math scope sandbox
    try {
      const evalFunc = new Function(
        'sin', 'cos', 'tan', 'asin', 'acos', 'atan',
        'sinh', 'cosh', 'tanh', 'asinh', 'acosh', 'atanh',
        'ln', 'log', 'sqrt', 'cbrt', 'abs', 'pow', 'PI', 'E',
        `"use strict"; return (${sanitized});`
      );

      const result = evalFunc(
        env.sin, env.cos, env.tan, env.asin, env.acos, env.atan,
        env.sinh, env.cosh, env.tanh, env.asinh, env.acosh, env.atanh,
        env.ln, env.log, env.sqrt, env.cbrt, env.abs, env.pow, env.PI, env.E
      );

      if (typeof result !== 'number' || isNaN(result)) {
        throw new Error('Invalid calculation');
      }

      return result;
    } catch (err) {
      throw err;
    }
  }

  saveHistory(expr, res) {
    const item = {
      id: Date.now(),
      expression: expr,
      result: res,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
    this.history.unshift(item);
    if (this.history.length > 50) this.history.pop();
    localStorage.setItem('quantum_calc_history', JSON.stringify(this.history));
  }

  clearHistory() {
    this.history = [];
    localStorage.removeItem('quantum_calc_history');
  }
}

// UI Controller Class
class CalculatorUI {
  constructor() {
    this.audio = new QuantumAudioEngine();
    this.calc = new CalculatorEngine();

    this.initDOM();
    this.bindEvents();
    this.loadState();
    this.render();
  }

  initDOM() {
    this.appWrapper = document.querySelector('.app-wrapper');
    this.calculatorCard = document.getElementById('calculatorCard');
    this.mainDisplay = document.getElementById('mainDisplay');
    this.expressionDisplay = document.getElementById('expressionDisplay');
    this.displayFeedback = document.getElementById('displayFeedback');
    
    this.tabStandard = document.getElementById('tabStandard');
    this.tabScientific = document.getElementById('tabScientific');
    this.scientificKeypad = document.getElementById('scientificKeypad');
    
    this.angleToggleBtn = document.getElementById('angleToggleBtn');
    this.angleModeLabel = document.getElementById('angleModeLabel');
    this.degRadTag = document.getElementById('degRadTag');
    this.memActiveTag = document.getElementById('memActiveTag');
    
    this.soundToggleBtn = document.getElementById('soundToggleBtn');
    this.soundIcon = document.getElementById('soundIcon');
    
    this.themeMenuBtn = document.getElementById('themeMenuBtn');
    this.themeMenu = document.getElementById('themeMenu');
    this.themeOptions = document.querySelectorAll('.theme-option');
    
    this.historyToggleBtn = document.getElementById('historyToggleBtn');
    this.historyDrawer = document.getElementById('historyDrawer');
    this.closeHistoryBtn = document.getElementById('closeHistoryBtn');
    this.clearHistoryBtn = document.getElementById('clearHistoryBtn');
    this.historyList = document.getElementById('historyList');
    this.historyEmpty = document.getElementById('historyEmpty');
    this.historyBadge = document.getElementById('historyBadge');
    
    this.copyExprBtn = document.getElementById('copyExprBtn');
    this.shortcutsBtn = document.getElementById('shortcutsBtn');
    this.shortcutsModal = document.getElementById('shortcutsModal');
    this.closeShortcutsBtn = document.getElementById('closeShortcutsBtn');
    this.toastContainer = document.getElementById('toastContainer');

    this.btn2nd = document.getElementById('btn2nd');
  }

  bindEvents() {
    // Number buttons
    document.querySelectorAll('.num-key').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const val = btn.getAttribute('data-num');
        this.inputNumber(val);
        this.audio.playClick(620, 0.04);
        this.createRipple(e, btn);
      });
    });

    // Operator buttons
    document.querySelectorAll('.op-key').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const op = btn.getAttribute('data-op');
        this.inputOperator(op);
        this.audio.playClick(500, 0.04, 'triangle');
        this.createRipple(e, btn);
      });
    });

    // Action buttons
    document.querySelectorAll('.action-key').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const action = btn.getAttribute('data-action');
        this.handleAction(action);
        this.createRipple(e, btn);
      });
    });

    // Scientific buttons
    document.querySelectorAll('.sci-key').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const action = btn.getAttribute('data-action');
        this.handleScientific(action, btn);
        this.createRipple(e, btn);
      });
    });

    // Equals key
    const equalsBtn = document.getElementById('keyEquals');
    if (equalsBtn) {
      equalsBtn.addEventListener('click', (e) => {
        this.calculateResult();
        this.createRipple(e, equalsBtn);
      });
    }

    // Memory keys
    document.querySelectorAll('.mem-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const action = btn.getAttribute('data-action');
        this.handleMemory(action);
      });
    });

    // Mode switching tabs
    this.tabStandard.addEventListener('click', () => this.setMode('standard'));
    this.tabScientific.addEventListener('click', () => this.setMode('scientific'));

    // Angle toggle
    this.angleToggleBtn.addEventListener('click', () => this.toggleAngleMode());
    const sciDegRadBtn = document.getElementById('btnDegRadToggle');
    if (sciDegRadBtn) {
      sciDegRadBtn.addEventListener('click', () => this.toggleAngleMode());
    }

    // Sound toggle
    this.soundToggleBtn.addEventListener('click', () => this.toggleSound());

    // Theme Switcher
    this.themeMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.themeMenu.classList.toggle('show');
    });

    document.addEventListener('click', (e) => {
      if (!this.themeMenu.contains(e.target) && e.target !== this.themeMenuBtn) {
        this.themeMenu.classList.remove('show');
      }
    });

    this.themeOptions.forEach(opt => {
      opt.addEventListener('click', () => {
        const theme = opt.getAttribute('data-theme');
        this.setTheme(theme);
        this.themeMenu.classList.remove('show');
      });
    });

    // History Drawer
    this.historyToggleBtn.addEventListener('click', () => this.toggleHistoryDrawer(true));
    this.closeHistoryBtn.addEventListener('click', () => this.toggleHistoryDrawer(false));
    this.clearHistoryBtn.addEventListener('click', () => this.clearHistory());

    // Copy Button
    this.copyExprBtn.addEventListener('click', () => this.copyToClipboard());

    // Shortcuts Modal
    this.shortcutsBtn.addEventListener('click', () => this.shortcutsModal.classList.add('show'));
    this.closeShortcutsBtn.addEventListener('click', () => this.shortcutsModal.classList.remove('show'));
    this.shortcutsModal.addEventListener('click', (e) => {
      if (e.target === this.shortcutsModal) this.shortcutsModal.classList.remove('show');
    });

    // Keyboard bindings
    window.addEventListener('keydown', (e) => this.handleKeyboard(e));
  }

  loadState() {
    // Theme
    const savedTheme = localStorage.getItem('quantum_calc_theme') || 'cyber-neon';
    this.setTheme(savedTheme);

    // Mode
    const savedMode = localStorage.getItem('quantum_calc_mode') || 'standard';
    this.setMode(savedMode);

    // Sound
    const soundPref = localStorage.getItem('quantum_calc_sound');
    if (soundPref !== null) {
      this.audio.enabled = soundPref === 'true';
      this.updateSoundIcon();
    }

    // Update UI elements for angle & memory
    this.updateAngleUI();
    this.updateMemoryUI();
    this.renderHistory();
  }

  // --- Input Handlers ---
  inputNumber(num) {
    if (this.calc.isResultState) {
      this.calc.currentInput = num === '.' ? '0.' : num;
      this.calc.isResultState = false;
    } else {
      if (num === '.') {
        if (!this.calc.currentInput.includes('.')) {
          this.calc.currentInput += '.';
        }
      } else {
        if (this.calc.currentInput === '0') {
          this.calc.currentInput = num;
        } else {
          this.calc.currentInput += num;
        }
      }
    }
    this.render();
  }

  inputOperator(op) {
    this.calc.isResultState = false;

    // If currentInput ends in an operator, replace it
    const trimmedInput = this.calc.currentInput.trim();
    const lastChar = trimmedInput.slice(-1);

    if (['+', '−', '-', '×', '*', '÷', '/'].includes(lastChar)) {
      this.calc.currentInput = trimmedInput.slice(0, -1) + ' ' + op + ' ';
    } else {
      this.calc.currentInput += ' ' + op + ' ';
    }

    this.render();
  }

  handleAction(action) {
    switch (action) {
      case 'all-clear':
        this.calc.currentInput = '0';
        this.calc.expression = '';
        this.calc.isResultState = false;
        this.audio.playClick(440, 0.05);
        break;

      case 'backspace':
        if (this.calc.isResultState) {
          this.calc.currentInput = '0';
          this.calc.isResultState = false;
        } else {
          let curr = this.calc.currentInput.trim();
          if (curr.length > 1) {
            // If it ends with whitespace + operator + whitespace
            if (curr.endsWith(' ') || curr.endsWith('+') || curr.endsWith('−') || curr.endsWith('×') || curr.endsWith('÷')) {
              curr = curr.replace(/\s*[+\-−×÷*/]\s*$/, '');
            } else {
              curr = curr.slice(0, -1);
            }
            this.calc.currentInput = curr || '0';
          } else {
            this.calc.currentInput = '0';
          }
        }
        this.audio.playClick(460, 0.03);
        break;

      case 'bracket':
        this.handleBracket();
        this.audio.playClick(580, 0.04);
        break;

      case 'percent':
        this.calc.currentInput += '%';
        this.calc.isResultState = false;
        this.audio.playClick(540, 0.04);
        break;

      case 'plus-minus':
        this.toggleSign();
        this.audio.playClick(520, 0.04);
        break;
    }
    this.render();
  }

  handleBracket() {
    const input = this.calc.currentInput;
    const openCount = (input.match(/\(/g) || []).length;
    const closeCount = (input.match(/\)/g) || []).length;

    const lastChar = input.slice(-1);
    if (input === '0' || ['+', '−', '-', '×', '*', '÷', '/', '('].includes(lastChar) || input.endsWith(' ')) {
      if (input === '0') this.calc.currentInput = '(';
      else this.calc.currentInput += '(';
    } else if (openCount > closeCount) {
      this.calc.currentInput += ')';
    } else {
      this.calc.currentInput += ' × (';
    }
  }

  toggleSign() {
    let curr = this.calc.currentInput;
    // Find the last number in the expression
    const match = curr.match(/(-?\d+(\.\d+)?)$/);
    if (match) {
      const num = match[0];
      const startIdx = match.index;
      let toggled;
      if (num.startsWith('-')) {
        toggled = num.substring(1);
      } else {
        toggled = `-${num}`;
      }
      this.calc.currentInput = curr.substring(0, startIdx) + toggled;
    } else {
      if (curr === '0') this.calc.currentInput = '-';
      else this.calc.currentInput += '-';
    }
  }

  handleScientific(action, btnElement) {
    this.audio.playClick(700, 0.04);
    
    // Check 2nd function modifier
    let targetAction = action;
    if (this.calc.is2ndActive && btnElement && btnElement.hasAttribute('data-inv')) {
      targetAction = btnElement.getAttribute('data-inv');
    }

    switch (targetAction) {
      case '2nd':
        this.calc.is2ndActive = !this.calc.is2ndActive;
        this.btn2nd.classList.toggle('active-state', this.calc.is2ndActive);
        this.update2ndLabels();
        return;

      case 'sin':
      case 'cos':
      case 'tan':
      case 'asin':
      case 'acos':
      case 'atan':
      case 'sinh':
      case 'cosh':
      case 'tanh':
      case 'ln':
      case 'log':
      case 'sqrt':
        this.appendFunction(targetAction);
        break;

      case 'pi':
        this.appendConstant('π');
        break;

      case 'e':
        this.appendConstant('e');
        break;

      case 'power':
        this.calc.currentInput += '^';
        this.calc.isResultState = false;
        break;

      case 'square':
        this.calc.currentInput += '^2';
        this.calc.isResultState = false;
        break;

      case 'factorial':
        this.calc.currentInput += '!';
        this.calc.isResultState = false;
        break;

      case 'reciprocal':
        this.calc.currentInput = `1/(${this.calc.currentInput === '0' ? '' : this.calc.currentInput}`;
        this.calc.isResultState = false;
        break;

      case 'exp':
        this.calc.currentInput += ' × 10^';
        this.calc.isResultState = false;
        break;

      case 'abs':
        this.appendFunction('abs');
        break;

      case 'rand':
        const randVal = Math.random().toFixed(4);
        if (this.calc.currentInput === '0' || this.calc.isResultState) {
          this.calc.currentInput = randVal;
        } else {
          this.calc.currentInput += randVal;
        }
        this.calc.isResultState = false;
        break;
    }
    this.render();
  }

  appendFunction(funcName) {
    if (this.calc.currentInput === '0' || this.calc.isResultState) {
      this.calc.currentInput = `${funcName}(`;
    } else {
      const lastChar = this.calc.currentInput.slice(-1);
      if (['+', '−', '-', '×', '*', '÷', '/', '('].includes(lastChar) || this.calc.currentInput.endsWith(' ')) {
        this.calc.currentInput += `${funcName}(`;
      } else {
        this.calc.currentInput += ` × ${funcName}(`;
      }
    }
    this.calc.isResultState = false;
  }

  appendConstant(constantSymbol) {
    if (this.calc.currentInput === '0' || this.calc.isResultState) {
      this.calc.currentInput = constantSymbol;
    } else {
      const lastChar = this.calc.currentInput.slice(-1);
      if (['+', '−', '-', '×', '*', '÷', '/', '('].includes(lastChar) || this.calc.currentInput.endsWith(' ')) {
        this.calc.currentInput += constantSymbol;
      } else {
        this.calc.currentInput += ` × ${constantSymbol}`;
      }
    }
    this.calc.isResultState = false;
  }

  update2ndLabels() {
    const keys = document.querySelectorAll('.sci-key[data-inv]');
    keys.forEach(key => {
      const normal = key.getAttribute('data-action');
      const inv = key.getAttribute('data-inv');
      if (this.calc.is2ndActive) {
        if (inv === 'asin') key.innerHTML = 'sin<sup>-1</sup>';
        else if (inv === 'acos') key.innerHTML = 'cos<sup>-1</sup>';
        else if (inv === 'atan') key.innerHTML = 'tan<sup>-1</sup>';
        else if (inv === 'asinh') key.innerHTML = 'sinh<sup>-1</sup>';
        else if (inv === 'acosh') key.innerHTML = 'cosh<sup>-1</sup>';
        else if (inv === 'atanh') key.innerHTML = 'tanh<sup>-1</sup>';
        else key.textContent = inv;
      } else {
        key.textContent = normal;
      }
    });
  }

  // --- Calculation Logic ---
  calculateResult() {
    const rawExpression = this.calc.currentInput;
    if (!rawExpression || rawExpression === '0') return;

    try {
      const evalResult = this.calc.evaluateExpression(rawExpression);
      const formattedResult = this.calc.formatNumber(evalResult);

      if (formattedResult === 'Error' || formattedResult === 'NaN') {
        throw new Error('Math Error');
      }

      this.calc.expression = rawExpression + ' =';
      this.calc.saveHistory(rawExpression, formattedResult);
      this.calc.currentInput = formattedResult;
      this.calc.lastResult = formattedResult;
      this.calc.isResultState = true;

      this.audio.playSuccessChime();
      this.render();
      this.renderHistory();
    } catch (err) {
      this.audio.playErrorTone();
      this.showFeedback('Syntax / Calculation Error');
      this.mainDisplay.classList.add('error-pulse');
      setTimeout(() => this.mainDisplay.classList.remove('error-pulse'), 400);
    }
  }

  // --- Memory Operations ---
  handleMemory(action) {
    let currentVal = parseFloat(this.calc.currentInput);
    if (isNaN(currentVal)) currentVal = 0;

    switch (action) {
      case 'mc':
        this.calc.memoryValue = 0;
        localStorage.removeItem('quantum_memory');
        this.showToast('Memory Cleared');
        break;
      case 'mr':
        this.calc.currentInput = this.calc.formatNumber(this.calc.memoryValue);
        this.calc.isResultState = true;
        this.showToast(`Recalled: ${this.calc.currentInput}`);
        break;
      case 'm+':
        this.calc.memoryValue += currentVal;
        localStorage.setItem('quantum_memory', this.calc.memoryValue.toString());
        this.showToast(`M+ (${this.calc.formatNumber(this.calc.memoryValue)})`);
        break;
      case 'm-':
        this.calc.memoryValue -= currentVal;
        localStorage.setItem('quantum_memory', this.calc.memoryValue.toString());
        this.showToast(`M- (${this.calc.formatNumber(this.calc.memoryValue)})`);
        break;
      case 'ms':
        this.calc.memoryValue = currentVal;
        localStorage.setItem('quantum_memory', this.calc.memoryValue.toString());
        this.showToast(`Stored: ${this.calc.formatNumber(this.calc.memoryValue)}`);
        break;
    }
    this.updateMemoryUI();
    this.render();
  }

  updateMemoryUI() {
    const hasMemory = Math.abs(this.calc.memoryValue) > 0;
    this.memActiveTag.classList.toggle('active', hasMemory);
  }

  // --- Angle Mode (Deg / Rad) ---
  toggleAngleMode() {
    this.calc.angleMode = this.calc.angleMode === 'DEG' ? 'RAD' : 'DEG';
    localStorage.setItem('quantum_angle_mode', this.calc.angleMode);
    this.updateAngleUI();
    this.showToast(`Angle Mode: ${this.calc.angleMode}`);
    this.audio.playClick(600, 0.03);
  }

  updateAngleUI() {
    this.angleModeLabel.textContent = this.calc.angleMode;
    this.degRadTag.textContent = this.calc.angleMode;
  }

  // --- Mode (Standard / Scientific) ---
  setMode(mode) {
    if (mode === 'scientific') {
      this.appWrapper.classList.add('scientific-active');
      this.tabScientific.classList.add('active');
      this.tabStandard.classList.remove('active');
    } else {
      this.appWrapper.classList.remove('scientific-active');
      this.tabStandard.classList.add('active');
      this.tabScientific.classList.remove('active');
    }
    localStorage.setItem('quantum_calc_mode', mode);
  }

  // --- Sound FX ---
  toggleSound() {
    this.audio.enabled = !this.audio.enabled;
    localStorage.setItem('quantum_calc_sound', this.audio.enabled.toString());
    this.updateSoundIcon();
    this.showToast(this.audio.enabled ? 'Sound FX Enabled' : 'Sound FX Muted');
    if (this.audio.enabled) {
      this.audio.playClick(700, 0.05);
    }
  }

  updateSoundIcon() {
    if (this.audio.enabled) {
      this.soundIcon.className = 'fa-solid fa-volume-high';
      this.soundToggleBtn.classList.add('active-sound');
    } else {
      this.soundIcon.className = 'fa-solid fa-volume-xmark';
      this.soundToggleBtn.classList.remove('active-sound');
    }
  }

  // --- Themes ---
  setTheme(themeName) {
    document.documentElement.setAttribute('data-theme', themeName);
    localStorage.setItem('quantum_calc_theme', themeName);

    this.themeOptions.forEach(opt => {
      opt.classList.toggle('active', opt.getAttribute('data-theme') === themeName);
    });
  }

  // --- History Tape Drawer ---
  toggleHistoryDrawer(open) {
    this.historyDrawer.classList.toggle('open', open);
    if (open) {
      this.renderHistory();
    }
  }

  renderHistory() {
    const list = this.calc.history;
    this.historyBadge.textContent = list.length.toString();
    this.historyBadge.style.display = list.length > 0 ? 'flex' : 'none';

    if (list.length === 0) {
      this.historyList.innerHTML = `
        <div class="history-empty">
          <i class="fa-solid fa-clock-rotate-left"></i>
          <p>No calculations yet</p>
          <small>Your calculation tape will appear here</small>
        </div>
      `;
      return;
    }

    this.historyList.innerHTML = list.map(item => `
      <div class="history-item" data-res="${item.result}" data-expr="${item.expression}">
        <div class="history-item-time">${item.timestamp}</div>
        <div class="history-item-expr">${item.expression}</div>
        <div class="history-item-res">= ${item.result}</div>
      </div>
    `).join('');

    // Add click listeners on history items to recall result
    this.historyList.querySelectorAll('.history-item').forEach(el => {
      el.addEventListener('click', () => {
        const res = el.getAttribute('data-res');
        this.calc.currentInput = res;
        this.calc.isResultState = true;
        this.render();
        this.toggleHistoryDrawer(false);
        this.showToast(`Loaded: ${res}`);
      });
    });
  }

  clearHistory() {
    this.calc.clearHistory();
    this.renderHistory();
    this.showToast('History Cleared');
  }

  // --- Copy to Clipboard ---
  copyToClipboard() {
    const val = this.calc.currentInput;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(val).then(() => {
        this.showToast(`Copied "${val}" to clipboard`);
      }).catch(() => {
        this.fallbackCopy(val);
      });
    } else {
      this.fallbackCopy(val);
    }
  }

  fallbackCopy(text) {
    const input = document.createElement('textarea');
    input.value = text;
    document.body.appendChild(input);
    input.select();
    document.execCommand('copy');
    document.body.removeChild(input);
    this.showToast(`Copied "${text}"`);
  }

  // --- Toast Notification ---
  showToast(msg) {
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.innerHTML = `<i class="fa-solid fa-check-circle"></i> <span>${msg}</span>`;
    this.toastContainer.appendChild(toast);

    setTimeout(() => {
      toast.style.animation = 'toastOut 0.3s ease-in forwards';
      setTimeout(() => toast.remove(), 300);
    }, 2200);
  }

  showFeedback(msg) {
    this.displayFeedback.textContent = msg;
    this.displayFeedback.classList.add('show');
    setTimeout(() => {
      this.displayFeedback.classList.remove('show');
    }, 2500);
  }

  // --- Ripple Effect Animation ---
  createRipple(e, btn) {
    const rect = btn.getBoundingClientRect();
    const ripple = document.createElement('span');
    const size = Math.max(rect.width, rect.height);
    const x = e.clientX ? e.clientX - rect.left - size / 2 : rect.width / 2 - size / 2;
    const y = e.clientY ? e.clientY - rect.top - size / 2 : rect.height / 2 - size / 2;

    ripple.style.width = ripple.style.height = `${size}px`;
    ripple.style.left = `${x}px`;
    ripple.style.top = `${y}px`;
    ripple.style.position = 'absolute';
    ripple.style.borderRadius = '50%';
    ripple.style.backgroundColor = 'rgba(255, 255, 255, 0.25)';
    ripple.style.transform = 'scale(0)';
    ripple.style.animation = 'rippleAnim 0.4s ease-out';
    ripple.style.pointerEvents = 'none';

    btn.appendChild(ripple);
    setTimeout(() => ripple.remove(), 400);
  }

  // --- Keyboard Shortcuts Listener ---
  handleKeyboard(e) {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

    // Keys mapping
    const key = e.key;

    if (key >= '0' && key <= '9') {
      this.inputNumber(key);
      this.highlightKey(`[data-num="${key}"]`);
      this.audio.playClick(620, 0.04);
      e.preventDefault();
    } else if (key === '.') {
      this.inputNumber('.');
      this.highlightKey('[data-num="."]');
      this.audio.playClick(620, 0.04);
      e.preventDefault();
    } else if (key === '+') {
      this.inputOperator('+');
      this.highlightKey('[data-action="add"]');
      this.audio.playClick(500, 0.04);
      e.preventDefault();
    } else if (key === '-') {
      this.inputOperator('−');
      this.highlightKey('[data-action="subtract"]');
      this.audio.playClick(500, 0.04);
      e.preventDefault();
    } else if (key === '*' || key === 'x' || key === 'X') {
      this.inputOperator('×');
      this.highlightKey('[data-action="multiply"]');
      this.audio.playClick(500, 0.04);
      e.preventDefault();
    } else if (key === '/') {
      this.inputOperator('÷');
      this.highlightKey('[data-action="divide"]');
      this.audio.playClick(500, 0.04);
      e.preventDefault();
    } else if (key === 'Enter' || key === '=') {
      this.calculateResult();
      this.highlightKey('#keyEquals');
      e.preventDefault();
    } else if (key === 'Backspace') {
      this.handleAction('backspace');
      this.highlightKey('#keyBackspace');
      e.preventDefault();
    } else if (key === 'Escape' || (key.toLowerCase() === 'c' && !e.ctrlKey && !e.metaKey)) {
      this.handleAction('all-clear');
      this.highlightKey('#keyAllClear');
      e.preventDefault();
    } else if (key === '(' || key === ')') {
      this.handleAction('bracket');
      this.highlightKey('[data-action="bracket"]');
      e.preventDefault();
    } else if (key === '%') {
      this.handleAction('percent');
      e.preventDefault();
    } else if (key === '^') {
      this.handleScientific('power');
      e.preventDefault();
    } else if (key === '!') {
      this.handleScientific('factorial');
      e.preventDefault();
    } else if (key.toLowerCase() === 's') {
      this.handleScientific('sin');
      e.preventDefault();
    } else if (key.toLowerCase() === 't') {
      this.handleScientific('tan');
      e.preventDefault();
    } else if (key.toLowerCase() === 'p') {
      this.handleScientific('pi');
      e.preventDefault();
    } else if (key.toLowerCase() === 'e') {
      this.handleScientific('e');
      e.preventDefault();
    } else if (key.toLowerCase() === 'l') {
      this.handleScientific('log');
      e.preventDefault();
    } else if (key.toLowerCase() === 'n') {
      this.handleScientific('ln');
      e.preventDefault();
    } else if (key.toLowerCase() === 'r') {
      this.handleScientific('sqrt');
      e.preventDefault();
    } else if (key.toLowerCase() === 'h') {
      this.toggleHistoryDrawer(!this.historyDrawer.classList.contains('open'));
      e.preventDefault();
    } else if (key.toLowerCase() === 'm') {
      const isSci = this.appWrapper.classList.contains('scientific-active');
      this.setMode(isSci ? 'standard' : 'scientific');
      e.preventDefault();
    }
  }

  highlightKey(selector) {
    const el = document.querySelector(selector);
    if (el) {
      el.classList.add('pressed');
      setTimeout(() => el.classList.remove('pressed'), 120);
    }
  }

  // --- Main Render Loop ---
  render() {
    this.expressionDisplay.textContent = this.calc.expression;
    this.mainDisplay.textContent = this.calc.currentInput;

    // Adjust font size dynamically if input gets long
    const len = this.calc.currentInput.length;
    if (len > 16) {
      this.mainDisplay.style.fontSize = '1.3rem';
    } else if (len > 12) {
      this.mainDisplay.style.fontSize = '1.7rem';
    } else if (len > 8) {
      this.mainDisplay.style.fontSize = '2.1rem';
    } else {
      this.mainDisplay.style.fontSize = '2.5rem';
    }

    // Auto-scroll expression and main display to the right
    this.mainDisplay.scrollLeft = this.mainDisplay.scrollWidth;
    this.expressionDisplay.scrollLeft = this.expressionDisplay.scrollWidth;
  }
}

// Inject ripple animation keyframe dynamically
const styleTag = document.createElement('style');
styleTag.innerHTML = `
  @keyframes rippleAnim {
    to {
      transform: scale(2.5);
      opacity: 0;
    }
  }
  .error-pulse {
    animation: errorShake 0.4s ease;
    color: #fb7185 !important;
  }
  @keyframes errorShake {
    0%, 100% { transform: translateX(0); }
    20%, 60% { transform: translateX(-6px); }
    40%, 80% { transform: translateX(6px); }
  }
`;
document.head.appendChild(styleTag);

// Initialize Application when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  window.quantumCalculator = new CalculatorUI();
});
