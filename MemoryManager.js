class MemoryManager {
    // =========================================================================
    // SECTION 1: Memory Initialization & Block Splitting
    // Sets up the initial contiguous memory pool as a single free block and
    // provides helpers to reset memory or split a free block during allocation.
    // =========================================================================
    constructor(totalSize) {
        this.totalSize = totalSize;
        // Initially, memory consists of one large contiguous free block
        this.blocks = [
            { id: 1, start: 0, size: totalSize, isFree: true, processId: null }
        ];
        this.nextBlockId = 2;
    }

    // Resets the memory back to its initial single-block state
    reset(newTotalSize = this.totalSize) {
        this.totalSize = newTotalSize;
        this.blocks = [
            { id: 1, start: 0, size: newTotalSize, isFree: true, processId: null }
        ];
        this.nextBlockId = 2;
    }

    // Helper method to split a free block when allocating memory to a new process
    splitBlock(blockIndex, processId, processSize) {
        const block = this.blocks[blockIndex];
        const remainingSize = block.size - processSize;

        // Update the current block to mark it as allocated to the process
        block.size = processSize;
        block.isFree = false;
        block.processId = processId;

        // If unused space remains, create a new free block immediately after it
        if (remainingSize > 0) {
            const newFreeBlock = {
                id: this.nextBlockId++,
                start: block.start + processSize,
                size: remainingSize,
                isFree: true,
                processId: null
            };
            // Insert the new free block into the array right after the allocated block
            this.blocks.splice(blockIndex + 1, 0, newFreeBlock);
        }
    }

    // =========================================================================
    // SECTION 2: Dynamic Memory Allocation Algorithms
    // Implements First Fit, Best Fit, and Worst Fit strategies to find and
    // allocate suitable free blocks while preventing duplicate process IDs.
    // =========================================================================

    // 1. First Fit Algorithm: Allocates the first free block that is large enough
    allocateFirstFit(processId, processSize) {
        // Check if a process with the same ID already exists
        if (this.blocks.some(b => b.processId === processId)) {
            return { success: false, message: `Process ${processId} already exists!` };
        }

        for (let i = 0; i < this.blocks.length; i++) {
            if (this.blocks[i].isFree && this.blocks[i].size >= processSize) {
                this.splitBlock(i, processId, processSize);
                return { success: true, message: `Allocated ${processId} (${processSize}KB) using First Fit.` };
            }
        }
        return { success: false, message: `Not enough contiguous memory for ${processId} (${processSize}KB).` };
    }

    // 2. Best Fit Algorithm: Allocates the smallest free block that fits the process
    allocateBestFit(processId, processSize) {
        if (this.blocks.some(b => b.processId === processId)) {
            return { success: false, message: `Process ${processId} already exists!` };
        }

        let bestIdx = -1;
        let minDiff = Infinity;

        for (let i = 0; i < this.blocks.length; i++) {
            if (this.blocks[i].isFree && this.blocks[i].size >= processSize) {
                const diff = this.blocks[i].size - processSize;
                if (diff < minDiff) {
                    minDiff = diff;
                    bestIdx = i;
                }
            }
        }

        if (bestIdx !== -1) {
            this.splitBlock(bestIdx, processId, processSize);
            return { success: true, message: `Allocated ${processId} (${processSize}KB) using Best Fit.` };
        }
        return { success: false, message: `Not enough contiguous memory for ${processId} (${processSize}KB).` };
    }

    // 3. Worst Fit Algorithm: Allocates the largest available free block
    allocateWorstFit(processId, processSize) {
        if (this.blocks.some(b => b.processId === processId)) {
            return { success: false, message: `Process ${processId} already exists!` };
        }

        let worstIdx = -1;
        let maxDiff = -1;

        for (let i = 0; i < this.blocks.length; i++) {
            if (this.blocks[i].isFree && this.blocks[i].size >= processSize) {
                const diff = this.blocks[i].size - processSize;
                if (diff > maxDiff) {
                    maxDiff = diff;
                    worstIdx = i;
                }
            }
        }

        if (worstIdx !== -1) {
            this.splitBlock(worstIdx, processId, processSize);
            return { success: true, message: `Allocated ${processId} (${processSize}KB) using Worst Fit.` };
        }
        return { success: false, message: `Not enough contiguous memory for ${processId} (${processSize}KB).` };
    }

    // =========================================================================
    // SECTION 3: Deallocation, Coalescing & Fragmentation Metrics
    // Handles freeing memory when processes terminate, merging adjacent free
    // holes (coalescing), and calculating memory utilization/fragmentation stats.
    // =========================================================================

    // Frees the memory block occupied by a specific process
    deallocate(processId) {
        const index = this.blocks.findIndex(b => b.processId === processId);
        
        if (index === -1) {
            return { success: false, message: `Process ${processId} not found in memory.` };
        }

        // Mark the block as free
        this.blocks[index].isFree = true;
        this.blocks[index].processId = null;

        // Merge any adjacent free blocks (Coalescing)
        this.coalesce();

        return { success: true, message: `Deallocated ${processId} and merged adjacent free blocks.` };
    }

    // Merges adjacent free blocks in the memory array into single contiguous blocks
    coalesce() {
        for (let i = 0; i < this.blocks.length - 1; i++) {
            const current = this.blocks[i];
            const next = this.blocks[i + 1];

            if (current.isFree && next.isFree) {
                current.size += next.size; // Combine sizes of both free blocks
                this.blocks.splice(i + 1, 1); // Remove the merged second block
                i--; // Step back to check if a third consecutive free block follows
            }
        }
    }

    // Returns current memory statistics and external fragmentation percentage for the UI
    getStats() {
        let usedMemory = 0;
        let freeMemory = 0;
        let largestFreeBlock = 0;
        let freeBlocksCount = 0;

        for (const block of this.blocks) {
            if (block.isFree) {
                freeMemory += block.size;
                freeBlocksCount++;
                if (block.size > largestFreeBlock) {
                    largestFreeBlock = block.size;
                }
            } else {
                usedMemory += block.size;
            }
        }

        // External Fragmentation: percentage of free memory scattered outside the largest contiguous block
        const externalFragmentation = freeMemory > 0 
            ? (((freeMemory - largestFreeBlock) / freeMemory) * 100).toFixed(1) 
            : 0;

        return {
            totalSize: this.totalSize,
            usedMemory,
            freeMemory,
            largestFreeBlock,
            freeBlocksCount,
            externalFragmentation: Number(externalFragmentation)
        };
    }
}