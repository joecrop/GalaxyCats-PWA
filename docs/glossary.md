# Glossary

| Term | Meaning in code | What it is |
|---|---|---|
| **Cat** (Cosmic Kitten) | `Cat` | Stationary and colored. A galaxy of the same color absorbs it by sliding over it. Any other color blocks the slide. |
| **Galaxy** | `dock` cell | The slidable piece. Cells sharing a `pieceId` form one polyomino that moves as a unit. Has a **capacity**: how many cats it can still absorb. It vanishes at 0. |
| **Starred** | `starred` | A cat or galaxy with a star is a separate matching group: starred cats only dock in starred galaxies of the same color. |
| **Binary Galaxies** | `slideGroup` | Galaxies that share a group id slide together. Each absorbs by its own color and capacity. |
| **Solar Wind Lock** | `slideAxis` | A galaxy that can only slide along one axis. |
| **Locked Dock** | `lock` | Cannot slide until N galaxies have been filled. |
| **Veiled Galaxy** | `reveal` | Hides its color and cannot absorb until N galaxies have been filled. |
| **Supernova Core** | `fuse` | Must be filled before N galaxies have been filled elsewhere, or the level is lost (the only way to lose). |
| **Census Spire** (elevator) | `queue_entrance` | A tower holding a queue of cats. When a matching galaxy is parked at its door, the front cat is absorbed. "All doors" towers release to any side. Some sit just outside the grid. |
| **Debris Field / Tractor Tether / Shield Bulkhead** | `forcefield` | Barriers with a charge (`clear`). Colorless debris is chipped by any Sweeper or Cutter cat collected. A colored tether only by a Cutter whose beam color matches. A bulkhead loses a charge per cat of any color collected. |
| **Sweeper / Cutter** | `clearsBarriers`, `barrierColor` | A cat with a badge that chips barriers when collected. |
| **Cosmic Dust** | `cosmic_dust` | Immovable and blocks like a wall. |
| **Frozen Comet** | `comet_obstacle` | A slidable obstacle that never absorbs. |
| **Wall** | `wall` | Immovable and blocks. |
| **Asteroids** | `drift_asteroid`, `anchor_asteroid`, `drift_well` | Sliding into a drift asteroid pushes it (and any chain). Anchors never move. A well swallows a pushed asteroid and becomes an anchor. |
| **Conveyor lane / switch** | `conveyor`, `conveyor_switch` | A galaxy that stops on a lane rides it to the end. Sliding over a switch flips every lane with its target id. |
| **Move** | `Move` | Grab the piece at a cell, slide it N cells in one direction. One drag is one move. |
