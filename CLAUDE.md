# CLAUDE.md - Technical Notes for LLM Council

This file contains technical details, architectural decisions, and important implementation notes for future development sessions.

## Project Overview

LLM Council is a 3-stage deliberation system where multiple LLMs collaboratively answer user questions. The key innovation is anonymized peer review in Stage 2, preventing models from playing favorites.

## Architecture

### Backend Structure (`backend/`)

**`config.py`**
- Contains `COUNCIL_MODELS` (list of OpenRouter model identifiers)
- Contains `CHAIRMAN_MODEL` (model that synthesizes final answer)
- Uses environment variable `OPENROUTER_API_KEY` from `.env`
- Backend runs on **port 8001** (NOT 8000 - user had another app on 8000)

**`openrouter.py`**
- `query_model()`: Single async model query
- `query_models_parallel()`: Parallel queries using `asyncio.gather()`
- Returns dict with 'content' and optional 'reasoning_details'
- Graceful degradation: returns None on failure, continues with successful responses

**`council.py`** - The Core Logic
- `stage1_collect_responses()`: Parallel queries to all council models
- `stage2_collect_rankings()`:
  - Anonymizes responses as "Response A, B, C, etc."
  - Creates `label_to_model` mapping for de-anonymization
  - Prompts models to evaluate and rank (with strict format requirements)
  - Returns tuple: (rankings_list, label_to_model_dict)
  - Each ranking includes both raw text and `parsed_ranking` list
- `stage3_synthesize_final()`: Chairman synthesizes from all responses + rankings
- `parse_ranking_from_text()`: Extracts "FINAL RANKING:" section, handles both numbered lists and plain format
- `calculate_aggregate_rankings()`: Computes average rank position across all peer evaluations

**`storage.py`**
- JSON-based conversation storage in `data/conversations/`
- Each conversation: `{id, created_at, messages[]}`
- Assistant messages contain: `{role, stage1, stage2, stage3}`
- Note: metadata (label_to_model, aggregate_rankings) is NOT persisted to storage, only returned via API

**`main.py`**
- FastAPI app with CORS enabled for localhost:5173 and localhost:3000
- POST `/api/conversations/{id}/message` returns metadata in addition to stages
- Metadata includes: label_to_model mapping and aggregate_rankings

### Frontend Structure (`frontend/src/`)

**`App.jsx`**
- Main orchestration: manages conversations list and current conversation
- Handles message sending and metadata storage
- Important: metadata is stored in the UI state for display but not persisted to backend JSON

**`components/ChatInterface.jsx`**
- Multiline textarea (3 rows, resizable)
- Enter to send, Shift+Enter for new line
- User messages wrapped in markdown-content class for padding

**`components/Stage1.jsx`**
- Tab view of individual model responses
- ReactMarkdown rendering with markdown-content wrapper

**`components/Stage2.jsx`**
- **Critical Feature**: Tab view showing RAW evaluation text from each model
- De-anonymization happens CLIENT-SIDE for display (models receive anonymous labels)
- Shows "Extracted Ranking" below each evaluation so users can validate parsing
- Aggregate rankings shown with average position and vote count
- Explanatory text clarifies that boldface model names are for readability only

**`components/Stage3.jsx`**
- Final synthesized answer from chairman
- Green-tinted background (#f0fff0) to highlight conclusion

**Styling (`*.css`)**
- Light mode theme (not dark mode)
- Primary color: #4a90e2 (blue)
- Global markdown styling in `index.css` with `.markdown-content` class
- 12px padding on all markdown content to prevent cluttered appearance

## Key Design Decisions

### Stage 2 Prompt Format
The Stage 2 prompt is very specific to ensure parseable output:
```
1. Evaluate each response individually first
2. Provide "FINAL RANKING:" header
3. Numbered list format: "1. Response C", "2. Response A", etc.
4. No additional text after ranking section
```

This strict format allows reliable parsing while still getting thoughtful evaluations.

### De-anonymization Strategy
- Models receive: "Response A", "Response B", etc.
- Backend creates mapping: `{"Response A": "openai/gpt-5.1", ...}`
- Frontend displays model names in **bold** for readability
- Users see explanation that original evaluation used anonymous labels
- This prevents bias while maintaining transparency

### Error Handling Philosophy
- Continue with successful responses if some models fail (graceful degradation)
- Never fail the entire request due to single model failure
- Log errors but don't expose to user unless all models fail

### UI/UX Transparency
- All raw outputs are inspectable via tabs
- Parsed rankings shown below raw text for validation
- Users can verify system's interpretation of model outputs
- This builds trust and allows debugging of edge cases

## Important Implementation Details

### Relative Imports
All backend modules use relative imports (e.g., `from .config import ...`) not absolute imports. This is critical for Python's module system to work correctly when running as `python -m backend.main`.

### Port Configuration
- Backend: 8001 (changed from 8000 to avoid conflict)
- Frontend: 5173 (Vite default)
- Update both `backend/main.py` and `frontend/src/api.js` if changing

### Markdown Rendering
All ReactMarkdown components must be wrapped in `<div className="markdown-content">` for proper spacing. This class is defined globally in `index.css`.

### Model Configuration
Models are hardcoded in `backend/config.py`. Chairman can be same or different from council members. The current default is Gemini as chairman per user preference.

## Common Gotchas

1. **Module Import Errors**: Always run backend as `python -m backend.main` from project root, not from backend directory
2. **CORS Issues**: Frontend must match allowed origins in `main.py` CORS middleware
3. **Ranking Parse Failures**: If models don't follow format, fallback regex extracts any "Response X" patterns in order
4. **Missing Metadata**: Metadata is ephemeral (not persisted), only available in API responses

## Future Enhancement Ideas

- Configurable council/chairman via UI instead of config file
- Streaming responses instead of batch loading
- Export conversations to markdown/PDF
- Model performance analytics over time
- Custom ranking criteria (not just accuracy/insight)
- Support for reasoning models (o1, etc.) with special handling

## Testing Notes

Use `test_openrouter.py` to verify API connectivity and test different model identifiers before adding to council. The script tests both streaming and non-streaming modes.

## Data Flow Summary

```
User Query
    ↓
Stage 1: Parallel queries → [individual responses]
    ↓
Stage 2: Anonymize → Parallel ranking queries → [evaluations + parsed rankings]
    ↓
Aggregate Rankings Calculation → [sorted by avg position]
    ↓
Stage 3: Chairman synthesis with full context
    ↓
Return: {stage1, stage2, stage3, metadata}
    ↓
Frontend: Display with tabs + validation UI
```

The entire flow is async/parallel where possible to minimize latency.

---

# 英语单词大冒险 (Kids English Adventure)

This is the actual project in this repository. A single-page app for kids to learn English words through daily check-ins and earn game time as a reward.

## Project Type

Pure static frontend — **no build tools, no backend, no package manager**. Open `index.html` directly in a browser or serve with any static file server.

## How to Run

```bash
# Simplest: open directly
open index.html

# Or with a static server (if ES modules cause CORS issues)
python3 -m http.server 8080
# Then visit http://localhost:8080
```

**Important:** This project uses ES modules (`<script type="module">`), so it must be served over HTTP(S), not opened as `file://`. The `fetch('./data/words.json')` call will fail on `file://` due to CORS restrictions.

## Architecture

### Single Page, Section-Based Routing

The entire app is in one HTML file (`index.html`) with 6 sections shown/hidden via CSS class `active`:

| Section ID | Purpose |
|---|---|
| `auth-section` | Login / Register |
| `dashboard-section` | Home screen with stats and nav grid |
| `checkin-section` | Daily check-in: learn words, quiz, or spelling |
| `game-section` | Canvas-based airplane shooter (reward) |
| `exchange-section` | Exchange points for game time |
| `history-section` | Points transaction history |

Navigation is managed in `js/app.js` via `showSection(id)` which toggles `.active` class on sections.

### JS Module Structure (all in `js/`)

| File | Responsibility |
|---|---|
| `app.js` | Main controller — event binding, section routing, UI orchestration. Imports from all other modules. Inits on `DOMContentLoaded`. |
| `storage.js` | localStorage wrapper. Two keys only: `kids_english_users` (user DB as JSON object) and `kids_english_current_user` (active username). Exports `getCurrentUser()`, `saveUser()`, `updateCurrentUser()`, `addHistory()`, `addGameHistory()`. |
| `auth.js` | Login/register/logout. Uses simple `btoa` hashing (NOT crypto-secure — acceptable for kids project). User object shape defined here at registration. |
| `checkin.js` | Three learning modes: **Learn** (browse daily words), **Quiz** (EN→ZH multiple choice), **Spell** (ZH→EN typing). Stateful module with internal variables (`dailyWords`, `quizWord`, `spellWordIndex`, etc.). Fetches `data/words.json` to load word bank (~100 words). |
| `game.js` | Canvas-based airplane shooter game. requestAnimationFrame loop. Supports keyboard (arrows + space) and touch controls. Difficulty settings control enemy speed/spawn rate. Game time is consumed in real-time during play. |
| `points.js` | Points/game-time system. 50 points = 5 minutes (300 seconds) game time. Tracks check-in streak. `deductGameTime()` persists remaining time when game ends. |
| `ui.js` | Toast notifications (`showToast`), modal dialogs (`showConfirm`, `showAlert`). Pure DOM manipulation, no library dependencies. |

### Data Model (User Object, stored in localStorage)

```js
{
  username: string,       // lowercase, trimmed
  password: string,       // btoa(pwd + '_kids_english_salt')
  points: number,         // earned from check-ins, spent on game time
  gameTime: number,       // remaining game time in seconds
  checkinDates: string[], // ISO date strings (YYYY-MM-DD)
  checkinStreak: number,  // consecutive check-in days
  lastCheckinDate: string | null,
  history: [],            // { type, points, date, detail }
  gameHistory: []         // { score, date, timeUsed }
}
```

### Word Bank (`data/words.json`)

JSON array of ~100 objects with structure: `{ "en": "cat", "zh": "猫", "phonetic": "/kæt/" }`. Used by all three learning modes. Words are shuffled with Fisher-Yates before each session.

### CSS (`css/style.css`)

- Single 688-line stylesheet, no preprocessor
- CSS variables for theming (pink/red warm palette for kids)
- Mobile-first, max-width 480px centered layout
- `.section` display:none/block pattern for routing
- Canvas game HUD overlay styling
- Toast and modal dialog styles

## Key Flows

### Check-in Flow
```
Choose mode (Learn/Quiz/Spell) → Complete all words → "完成打卡" button → +10 points (+ streak bonus + quiz bonus)
```

### Game Time Economy
```
Daily check-in → Earn points → Exchange 50 points for 5 min game time → Play airplane shooter → Time consumed in real-time
```

## Technical Notes

- **No bundler**: ES modules are loaded natively by the browser. All imports use `./` relative paths with `.js` extensions.
- **No framework**: Pure vanilla JS with direct DOM manipulation.
- **Speech API**: `window.speechSynthesis` used for word pronunciation (English, rate 0.8).
- **Game canvas**: Dynamically sized to parent container width, 1.6 aspect ratio. Stars background scrolls for parallax effect.
- **Check-in date**: Uses `new Date().toISOString().slice(0, 10)` for YYYY-MM-DD format. Check-in is once per day max.
