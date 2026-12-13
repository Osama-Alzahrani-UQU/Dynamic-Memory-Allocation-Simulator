# Dynamic Memory Allocation Simulator

[![Live Demo](https://img.shields.io/badge/▶%20Live%20Simulator-Open%20Online-22D3EE?style=for-the-badge)](https://osama-alzahrani-uqu.github.io/Dynamic-Memory-Allocation-Simulator/)
[![HTML5](https://img.shields.io/badge/HTML5-Semantic-E34F26?style=for-the-badge&logo=html5&logoColor=white)](index.html)
[![CSS3](https://img.shields.io/badge/CSS3-Pure%203D%20UI-1572B6?style=for-the-badge&logo=css3&logoColor=white)](style.css)
[![JavaScript](https://img.shields.io/badge/JavaScript-Vanilla%20ES6%2B-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)](MemoryManager.js)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-Zero-34D399?style=for-the-badge)](#architecture--project-files)

> ### [Launch Live Interactive Simulator](https://osama-alzahrani-uqu.github.io/Dynamic-Memory-Allocation-Simulator/)
> Click the link above to run the simulator directly in any desktop or mobile browser — **no installation or setup required**.

An interactive Operating Systems web simulator for the **Dynamic Storage-Allocation Problem** (Chapter 9: Main Memory — *Operating System Concepts, 10th Edition*), visualizing **First-Fit**, **Best-Fit**, and **Worst-Fit** memory allocation, block splitting, adjacent-hole coalescing, and external fragmentation in real time.

---

## Table of Contents

- [Screenshots](#screenshots)
- [Overview](#overview)
- [Live Demo & Quick Start](#live-demo--quick-start)
- [Key Features](#key-features)
- [Allocation Strategies](#allocation-strategies)
- [Textbook Case (Slide 9.17)](#textbook-case-slide-917)
- [Architecture & Project Files](#architecture--project-files)
- [Engine API (`MemoryManager.js`)](#engine-api-memorymanagerjs)
- [Project Team](#project-team)

---

## Screenshots

### Simulator — Live Telemetry, Visual Memory Map & External Fragmentation
![Simulator Fragmentation View](screenshots/simulator-fragmentation.png)

### Simulator — Adjacent-Hole Coalescing & Address-Ordered Ledger
![Simulator Coalescing View](screenshots/simulator-coalescing.png)

### Chapter 9 Guide & 14K Textbook Case
![Chapter 9 Guide and Textbook Case](screenshots/guide-textbook.png)

### Credits
![Project Credits View](screenshots/credits.png)

---

## Overview

In variable-partition memory management, free memory is divided into scattered holes of varying sizes. Whenever a process arrives, the operating system selects a sufficiently large hole according to a placement strategy, splits the remaining space into a smaller hole, and merges adjacent holes (**coalescing**) when processes terminate.

This project strictly decouples the pure allocation engine (`MemoryManager.js`) from the interactive Cyber-OS visualization layer (`index.html`, `style.css`, `app.js`), running 100% client-side in any modern browser with zero external libraries or build steps.

---

## Live Demo & Quick Start

- **Always-On Live Website:** [https://osama-alzahrani-uqu.github.io/Dynamic-Memory-Allocation-Simulator/](https://osama-alzahrani-uqu.github.io/Dynamic-Memory-Allocation-Simulator/)
- **Run Offline Locally:**
  1. Download or clone the repository.
  2. Keep all files in the same folder.
  3. Open `index.html` in any browser.

```bash
git clone https://github.com/Osama-Alzahrani-UQU/Dynamic-Memory-Allocation-Simulator.git
cd Dynamic-Memory-Allocation-Simulator
```

---

## Key Features

- **Configurable Memory Pool:** Initialize or reset contiguous memory anywhere from `8 KB` to `4096 KB`.
- **Three Placement Strategies:** Switch dynamically between **First-Fit**, **Best-Fit**, and **Worst-Fit**.
- **Proportional Visual Memory Map:** Color-coded allocated partitions and hatched free holes with exact `start` and `end` byte offsets (`0` to `totalSize - 1`) plus an address-ordered block ledger.
- **Automatic Coalescing:** Deallocating any active process frees its block and automatically merges neighboring free holes (including 3-way merges when freeing a middle block).
- **Live Telemetry & Fragmentation Gauge:** Real-time metrics for Total Memory, Used Memory, Free Memory, Largest Free Hole, Free Holes Count, and External Fragmentation (`%`).
- **Execution Log:** Timestamped event log explaining every allocation, deallocation, reset, and fragmentation failure.
- **Ch. 9 Guide & One-Click Textbook Preset:** Built-in reference covering Variable Partitions, the 50-Percent Rule, Compaction, and a one-click **Load Textbook Example** loader.
- **Zero-Asset Pure CSS 3D Preloader:** Hardware-accelerated CSS 3D rotating book preloader using inline SVG artwork.

---

## Allocation Strategies

| Strategy | Selection Rule | Search Behavior | Leftover Hole |
| :--- | :--- | :--- | :--- |
| **First-Fit** | Allocates the **first** hole large enough (`size >= request`) | Scans from address `0`, stops at first match | Varies |
| **Best-Fit** | Allocates the **smallest** hole large enough | Scans all blocks for minimum leftover (`hole - request`) | Smallest |
| **Worst-Fit** | Allocates the **largest** available hole | Scans all blocks for maximum leftover (`hole - request`) | Largest |

**External Fragmentation Formula:**

$$\text{External Fragmentation (\%)} = \frac{\text{Free Memory} - \text{Largest Free Hole}}{\text{Free Memory}} \times 100$$

---

## Textbook Case (Slide 9.17)

The **Guide** view includes a one-click **Load Textbook Example** preset representing a `137 KB` memory pool with free holes of `8K`, `16K`, `12K`, `20K`, `4K`, and `29K` separated by allocated partitions, pre-filling a `14 KB` allocation request:

| Strategy | Simulator Placement (from address `0`) | Leftover | Textbook Figure |
| :--- | :--- | :--- | :--- |
| **First-Fit** | `16K` hole @ `17` | `2K` | `20K` hole (`6K` left — resumes after last allocated block) |
| **Best-Fit** | `16K` hole @ `17` | `2K` | `16K` hole (`2K` left) |
| **Worst-Fit** | `29K` hole @ `108` | `15K` | `29K` hole (`15K` left) |

---

## Architecture & Project Files

| File / Directory | Purpose |
| :--- | :--- |
| [`index.html`](index.html) | Three-view application shell (**Simulator**, **Guide**, **Credits**), persistent footer, and inline SVG sprite |
| [`style.css`](style.css) | Dark Cyber-OS theme, CSS 3D book preloader, responsive grid layout, and GPU-composited animations |
| [`MemoryManager.js`](MemoryManager.js) | Decoupled core simulation engine managing `blocks[]`, allocation algorithms, coalescing, and `getStats()` |
| [`app.js`](app.js) | UI controller, input validation, live telemetry rendering, visual memory strip, textbook preset loader, and event log |
| [`screenshots/`](screenshots) | Showcase screenshots of the Simulator, Guide, and Credits views |
| [`presentation.pptx`](presentation.pptx) | 11-slide project presentation with speaker notes covering architecture, demo walkthrough, LLM workflow, and testing |
| [`prompts.docx`](prompts.docx) | Documentation of the structured LLM prompting workflow used to build and verify the engine and frontend |
| [`Readme.txt`](Readme.txt) | Quick offline launch note |
| [`.github/workflows/pages.yml`](.github/workflows/pages.yml) | Automated GitHub Pages deployment workflow |

---

## Engine API (`MemoryManager.js`)

`MemoryManager` maintains an ordered `blocks` array (`{ id, start, size, isFree, processId }`) with zero UI dependencies:

- `new MemoryManager(totalSize)` — Initializes memory with a single contiguous free block.
- `reset(newTotalSize)` — Reinitializes the pool to `newTotalSize` KB.
- `allocateFirstFit(processId, processSize)` — Returns `{ success, message }`.
- `allocateBestFit(processId, processSize)` — Returns `{ success, message }`.
- `allocateWorstFit(processId, processSize)` — Returns `{ success, message }`.
- `deallocate(processId)` — Frees the process block, calls `coalesce()`, and returns `{ success, message }`.
- `getStats()` — Returns `{ totalSize, usedMemory, freeMemory, largestFreeBlock, freeBlocksCount, externalFragmentation }`.

---

## Project Team

**Supervised By:** `Dr. Daifallah Al-Saedi`

| Member | Role |
| :--- | :--- |
| **Rayan Khaled Al-Muhammadi** | Core Engine & Architecture (`MemoryManager.js`, Prompts 1–3) |
| **Osama Ahmed Al-Zahrani** | UI, Visualization & Live Demo (`index.html`, `style.css`, `app.js`, Prompt 4) |
| **Muath Mohammed Al-Zahrani** | Automated Testing, Edge-Case Verification & Documentation |
