import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const inputDir = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

interface Puzzle {
  id: string;
  width: number;
  height: number;
  rowClues: number[][];
  colClues: number[][];
}

function parseInput(): Puzzle[] {
  if (!readdirSync(inputDir).length) return [];
  const entries = readdirSync(inputDir).sort();
  const puzzles: Puzzle[] = [];
  for (const id of entries) {
    const filePath = join(inputDir, id, 'puzzle.txt');
    const content = readFileSync(filePath, 'utf8');
    const lines = content.split(/\r?\n/).filter(l => l.length > 0);
    if (lines.length === 0) continue;
    const [widthStr, heightStr] = lines[0].split(' ');
    const width = parseInt(widthStr, 10);
    const height = parseInt(heightStr, 10);
    
    const rowClues: number[][] = [];
    for (let r = 0; r < height; r++) {
      const line = lines[1 + r];
      if (!line || line.trim() === '' || line === '0') {
        rowClues.push([]);
      } else {
        rowClues.push(line.trim().split(/\s+/).map(Number));
      }
    }

    const colClues: number[][] = [];
    for (let c = 0; c < width; c++) {
      const line = lines[1 + height + c];
      if (!line || line.trim() === '' || line === '0') {
        colClues.push([]);
      } else {
        colClues.push(line.trim().split(/\s+/).map(Number));
      }
    }

    puzzles.push({ id, width, height, rowClues, colClues });
  }
  return puzzles;
}

function solvePuzzle(puzzle: Puzzle): Int8Array | null {
  const { width: W, height: H, rowClues, colClues } = puzzle;
  const totalLines = H + W;
  const grid = new Int8Array(W * H); // 0 = unknown, 1 = filled, 2 = empty

  function getLineLength(lineIdx: number): number {
    return lineIdx < H ? W : H;
  }

  function getClue(lineIdx: number): number[] {
    return lineIdx < H ? rowClues[lineIdx] : colClues[lineIdx - H];
  }

  function deduceLine(lineIdx: number, currentGrid: Int8Array): Int8Array | null {
    const L = getLineLength(lineIdx);
    const blocks = getClue(lineIdx);
    const m = blocks.length;

    const lineCells = new Int8Array(L);
    if (lineIdx < H) {
      const rowOffset = lineIdx * W;
      for (let c = 0; c < W; c++) {
        lineCells[c] = currentGrid[rowOffset + c];
      }
    } else {
      const colIdx = lineIdx - H;
      for (let r = 0; r < H; r++) {
        lineCells[r] = currentGrid[r * W + colIdx];
      }
    }

    const dimPos = L + 1;
    const dimJ = m + 1;
    const Fwd = new Uint8Array(dimPos * dimJ);
    const Can = new Uint8Array(dimPos * dimJ);

    Fwd[0 * dimJ + 0] = 1;

    for (let pos = 0; pos <= L; pos++) {
      for (let j = 0; j <= m; j++) {
        if (!Fwd[pos * dimJ + j]) continue;

        // 1. Skip cell pos if possible (pos < L and cell pos != 1)
        if (pos < L && lineCells[pos] !== 1) {
          Fwd[(pos + 1) * dimJ + j] = 1;
        }

        // 2. Place block j at pos if possible
        if (j < m) {
          const len = blocks[j];
          if (pos + len <= L) {
            let validBlock = true;
            for (let k = 0; k < len; k++) {
              if (lineCells[pos + k] === 2) {
                validBlock = false;
                break;
              }
            }
            if (validBlock) {
              const nextPos = pos + len === L ? L : pos + len + 1;
              if (nextPos <= L) {
                if (pos + len === L || lineCells[pos + len] !== 1) {
                  Fwd[nextPos * dimJ + (j + 1)] = 1;
                }
              }
            }
          }
        }
      }
    }

    Can[L * dimJ + m] = 1;

    for (let pos = L; pos >= 0; pos--) {
      for (let j = m; j >= 0; j--) {
        if (!Can[pos * dimJ + j]) continue;

        // Reverse of skip: can come from (pos - 1, j) if pos > 0 and cell pos - 1 != 1
        if (pos > 0 && lineCells[pos - 1] !== 1) {
          Can[(pos - 1) * dimJ + j] = 1;
        }

        // Reverse of place block j-1 ending at pos
        if (j > 0) {
          const blen = blocks[j - 1];
          if (pos === L) {
            // Try startPos = L - blen
            const startPos1 = L - blen;
            if (startPos1 >= 0) {
              let validBlock = true;
              for (let k = 0; k < blen; k++) {
                if (lineCells[startPos1 + k] === 2) {
                  validBlock = false;
                  break;
                }
              }
              if (validBlock) {
                Can[startPos1 * dimJ + (j - 1)] = 1;
              }
            }
            // Try startPos = L - blen - 1
            const startPos2 = L - blen - 1;
            if (startPos2 >= 0) {
              let validBlock = true;
              for (let k = 0; k < blen; k++) {
                if (lineCells[startPos2 + k] === 2) {
                  validBlock = false;
                  break;
                }
              }
              if (validBlock) {
                if (lineCells[L - 1] !== 1) {
                  Can[startPos2 * dimJ + (j - 1)] = 1;
                }
              }
            }
          } else {
            const startPos = pos - blen - 1;
            if (startPos >= 0) {
              let validBlock = true;
              for (let k = 0; k < blen; k++) {
                if (lineCells[startPos + k] === 2) {
                  validBlock = false;
                  break;
                }
              }
              if (validBlock) {
                // separator cell is at startPos + blen, which is pos - 1
                if (lineCells[pos - 1] !== 1) {
                  Can[startPos * dimJ + (j - 1)] = 1;
                }
              }
            }
          }
        }
      }
    }

    if (!Fwd[L * dimJ + m] || !Can[0 * dimJ + 0]) {
      return null;
    }

    const canFill = new Uint8Array(L);
    const canEmpty = new Uint8Array(L);

    for (let c = 0; c < L; c++) {
      if (lineCells[c] !== 1) {
        // (a) skipped cell in some state j
        for (let j = 0; j <= m; j++) {
          if (Fwd[c * dimJ + j] && Can[(c + 1) * dimJ + j]) {
            canEmpty[c] = 1;
            break;
          }
        }
        // (b) mandatory separator cell immediately after a placed block
        // block j placed at s = c - blocks[j], Fwd[s][j], block fits on [s, c), Can[c+1][j+1], and s + blen === c exactly
        if (!canEmpty[c]) {
          for (let j = 0; j < m; j++) {
            const blen = blocks[j];
            const s = c - blen;
            if (s >= 0 && s + blen === c && Fwd[s * dimJ + j]) {
              let fits = true;
              for (let k = 0; k < blen; k++) {
                if (lineCells[s + k] === 2) {
                  fits = false;
                  break;
                }
              }
              if (fits) {
                const nextPos = c + 1;
                if (nextPos <= L && Can[nextPos * dimJ + (j + 1)]) {
                  canEmpty[c] = 1;
                  break;
                }
              }
            }
          }
        }
      }

      // canFill: block j placed covering cell c (s <= c < s + blen)
      for (let j = 0; j < m; j++) {
        const blen = blocks[j];
        const minS = Math.max(0, c - blen + 1);
        const maxS = c;
        let foundFill = false;
        for (let s = minS; s <= maxS; s++) {
          if (Fwd[s * dimJ + j]) {
            let fits = true;
            for (let k = 0; k < blen; k++) {
              if (lineCells[s + k] === 2) {
                fits = false;
                break;
              }
            }
            if (fits) {
              const nextPos = s + blen === L ? L : s + blen + 1;
              if (Can[nextPos * dimJ + (j + 1)] && (s + blen === L || lineCells[s + blen] !== 1)) {
                foundFill = true;
                break;
              }
            }
          }
        }
        if (foundFill) {
          canFill[c] = 1;
          break;
        }
      }
    }

    const newCells = new Int8Array(L);
    for (let c = 0; c < L; c++) {
      const cf = canFill[c];
      const ce = canEmpty[c];
      if (!cf && !ce) return null;
      if (cf && !ce) newCells[c] = 1;
      else if (!cf && ce) newCells[c] = 2;
      else newCells[c] = 0;
    }

    return newCells;
  }

  function propagate(gridState: Int8Array, initialDirty: number[] | null): { grid: Int8Array; solved: boolean } | null {
    const current = new Int8Array(gridState);
    const dirty = new Uint8Array(totalLines);
    let dirtyCount = 0;

    if (initialDirty === null) {
      for (let i = 0; i < totalLines; i++) dirty[i] = 1;
      dirtyCount = totalLines;
    } else {
      for (const lineIdx of initialDirty) {
        if (!dirty[lineIdx]) {
          dirty[lineIdx] = 1;
          dirtyCount++;
        }
      }
    }

    while (dirtyCount > 0) {
      let lineIdx = -1;
      for (let i = 0; i < totalLines; i++) {
        if (dirty[i]) {
          lineIdx = i;
          dirty[i] = 0;
          dirtyCount--;
          break;
        }
      }
      if (lineIdx === -1) break;

      const deduced = deduceLine(lineIdx, current);
      if (!deduced) return null;

      if (lineIdx < H) {
        const rowOffset = lineIdx * W;
        for (let c = 0; c < W; c++) {
          const val = deduced[c];
          if (val !== 0) {
            const idx = rowOffset + c;
            const oldVal = current[idx];
            if (oldVal === 0) {
              current[idx] = val;
              const colLine = H + c;
              if (!dirty[colLine]) {
                dirty[colLine] = 1;
                dirtyCount++;
              }
            } else if (oldVal !== val) {
              return null;
            }
          }
        }
      } else {
        const colIdx = lineIdx - H;
        for (let r = 0; r < H; r++) {
          const val = deduced[r];
          if (val !== 0) {
            const idx = r * W + colIdx;
            const oldVal = current[idx];
            if (oldVal === 0) {
              current[idx] = val;
              const rowLine = r;
              if (!dirty[rowLine]) {
                dirty[rowLine] = 1;
                dirtyCount++;
              }
            } else if (oldVal !== val) {
              return null;
            }
          }
        }
      }
    }

    let solved = true;
    for (let i = 0; i < current.length; i++) {
      if (current[i] === 0) {
        solved = false;
        break;
      }
    }

    return { grid: current, solved };
  }

  const initialProp = propagate(grid, null);
  if (!initialProp) return null;
  if (initialProp.solved) return initialProp.grid;

  let nodeCount = 0;
  const area = W * H;
  const BUDGET = area > 2500 ? 800 : (area > 1600 ? 3000 : 40000);

  function search(gridState: Int8Array, branchCellIdx: number): Int8Array | null {
    if (nodeCount >= BUDGET) return null;
    nodeCount++;

    let initialDirty: number[] | null = null;
    if (branchCellIdx >= 0) {
      const r = Math.floor(branchCellIdx / W);
      const c = branchCellIdx % W;
      initialDirty = [r, H + c];
    }

    const prop = propagate(gridState, initialDirty);
    if (!prop) return null;
    if (prop.solved) return prop.grid;

    const snap = prop.grid;

    let bestLine = -1;
    let minUnknowns = Infinity;

    for (let i = 0; i < totalLines; i++) {
      let unknowns = 0;
      if (i < H) {
        const rowOffset = i * W;
        for (let c = 0; c < W; c++) {
          if (snap[rowOffset + c] === 0) unknowns++;
        }
      } else {
        const colIdx = i - H;
        for (let r = 0; r < H; r++) {
          if (snap[r * W + colIdx] === 0) unknowns++;
        }
      }
      if (unknowns > 0 && unknowns < minUnknowns) {
        minUnknowns = unknowns;
        bestLine = i;
      }
    }

    if (bestLine === -1) return null;

    let targetIdx = -1;
    if (bestLine < H) {
      const rowOffset = bestLine * W;
      for (let c = 0; c < W; c++) {
        if (snap[rowOffset + c] === 0) {
          targetIdx = rowOffset + c;
          break;
        }
      }
    } else {
      const colIdx = bestLine - H;
      for (let r = 0; r < H; r++) {
        if (snap[r * W + colIdx] === 0) {
          targetIdx = r * W + colIdx;
          break;
        }
      }
    }

    if (targetIdx === -1) return null;

    // Try filled (1) before empty (2)
    const grid1 = new Int8Array(snap);
    grid1[targetIdx] = 1;
    const res1 = search(grid1, targetIdx);
    if (res1) return res1;

    const grid2 = new Int8Array(snap);
    grid2[targetIdx] = 2;
    const res2 = search(grid2, targetIdx);
    if (res2) return res2;

    return null;
  }

  const searchResult = search(initialProp.grid, -1);
  if (searchResult) return searchResult;

  return initialProp.grid;
}

function main() {
  const puzzles = parseInput();
  for (const p of puzzles) {
    const solvedGrid = solvePuzzle(p);
    const { width: W, height: H, id } = p;
    
    const rows: string[] = [];
    for (let r = 0; r < H; r++) {
      let rowStr = '';
      for (let c = 0; c < W; c++) {
        const val = solvedGrid ? solvedGrid[r * W + c] : 0;
        if (val === 1) rowStr += '#';
        else rowStr += '.';
      }
      rows.push(rowStr);
    }

    mkdirSync(join(outputDir, id), { recursive: true });
    writeFileSync(join(outputDir, id, 'solution.txt'), rows.join('\n') + '\n');
  }
}

main();
