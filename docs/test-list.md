# Test list

This project follows [Canon TDD](https://tidyfirst.substack.com/p/canon-tdd): write a list of behaviours,
turn exactly one into a failing test, make it pass, refactor if that helps, and repeat until the list is empty.
Add new behaviours here first, and tick each one in the commit that makes it pass.

Drawing and sound are not on this list. They were converted to TypeScript from the first release, compared with it
side by side, and are covered by the browser tests in `test/browser`.

## Offline copy

- [x] Every published file is kept, and the page itself is kept under the address people open
- [x] The offline script and licence texts are left out
- [x] Changing any file gives a new version, and unchanged files keep the version
- [x] Old copies of this game are deleted, and copies of other games are left alone

## Landscape

- [x] Noise is smooth, repeatable, and zero at whole-number points
- [x] The same seed always gives the same island, and another seed gives another one
- [x] Every island ends in deep water before the edge of its map
- [x] Rain cuts valleys: it moves soil without raising the highest peak
- [x] Atolls stay low, with a lagoon in the middle
- [x] The ten islands are the same as in the version released before the move to TypeScript
- [x] Height between two grid points is blended
- [x] There is open sea where there is no island
- [x] An island is solid where it stands, including when it is turned and stretched
- [x] Islands come towards the player and are reused once they are behind
- [x] At most three islands exist at once
- [x] A mountain in the flight path is low enough to climb over
- [x] Only the island types of the current sector appear
- [x] No island appears while the sea ahead is kept clear, which makes room for ships

## Combat and scoring

- [x] Guns fire at a steady rate while the trigger is held, and more barrels fire at higher power
- [x] A bullet that crosses a fighter between two frames still hits it
- [x] A bullet that passes beside a fighter misses
- [x] Bullets stop at the ground and at the sea
- [x] Guns lead a target near the line of fire, and ignore one far from it
- [x] Destroying an enemy scores, and ten in a row raise the multiplier
- [x] Destroying a whole wave gives a bonus and drops its crate
- [x] An enemy that has been shot down cannot be hit again, and falls until it reaches the surface
- [x] An enemy round takes one armor, resets the chain and gives a moment of safety
- [x] A barrel roll dodges everything, costs half the bar, and needs half a bar
- [x] Colliding with an enemy hurts both
- [x] Each crate has its effect, up to its limit
- [x] A bomb needs a bomb in stock, and stock refills slowly up to three
- [x] A bomb near a ship is guided to it and damages it
- [x] A bomb on open water damages nothing
- [x] Shells burst where their ring was shown, a second later
- [x] Wingmen leave one at a time when the player is hit
- [x] Enemy aircraft climb over mountains
- [x] Fighters shoot at the player, bombers defend themselves, and aces give chase
- [x] Aircraft point where they fly
- [x] Bullets hit a ship on its hull, whichever way it lies
- [x] Ships drift by, shoot, sink once, and sometimes leave a crate
- [x] Aircraft get tougher in later sectors and tours, except the basic Zero
- [x] A hit makes an enemy flash

## Flying

- [x] The aircraft stays inside its limits
- [x] Rising ground ahead pushes the aircraft up
- [x] Flying into a mountain costs armor and throws the aircraft clear
- [x] Behind the title, the aircraft flies by itself over any mountain
- [x] An upright picture has a narrower flying area

## Game progress

- [x] A new run starts with full armor and three bombs in the first sector
- [x] Waves arrive one after another, and later ones join in as the sector goes on
- [x] Each flight path starts and ends where it should
- [x] Ships appear only where there is sea room
- [x] The boss of the sector appears at the end of it
- [x] No new wave comes just before the boss
- [x] Bosses stay in front, sweep from side to side, shoot, and call for help
- [x] The aircraft slows down for a ship boss, and bombs load faster
- [x] Destroying the boss clears enemy fire and leads to the next sector
- [x] After the last sector comes the first one again, harder
- [x] Losing the last armor ends the run and keeps the best score
- [x] Flying again after losing restarts the same sector with no score
- [x] Pausing freezes everything
- [x] The sky is empty once a run is over

## Controls

- [x] Keys steer, and diagonals are not faster
- [x] Pitch can be inverted for every kind of control
- [x] The mouse position sets where the aircraft goes
- [x] Dragging a finger moves the aircraft by the same distance on every screen shape
- [x] A gamepad steers, ignores small stick movements, and its buttons act once per press
- [x] The way the phone is held at take-off is the centre
- [x] Leaning and tipping the phone steer the same way whichever way round it is held
- [x] Without a motion sensor, steering falls back to dragging
- [x] Light tilt needs smaller movements
- [x] The picture is turned only when a touch device has the wrong shape for the chosen direction
- [x] Touches land where the finger is when the picture is turned
