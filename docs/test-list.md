# Test list

This project follows [Canon TDD](https://tidyfirst.substack.com/p/canon-tdd): write a list of behaviours,
turn exactly one into a failing test, make it pass, refactor if that helps, and repeat until the list is empty.
Add new behaviours here first, and tick each one in the commit that makes it pass.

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

- [ ] Guns fire at a steady rate while the trigger is held, and more barrels fire at higher power
- [ ] A bullet that crosses a fighter between two frames still hits it
- [ ] A bullet that passes beside a fighter misses
- [ ] Bullets stop at the ground and at the sea
- [ ] Guns lead a target near the line of fire, and ignore one far from it
- [ ] Destroying an enemy scores, and ten in a row raise the multiplier
- [ ] Destroying a whole wave gives a bonus and drops its crate
- [ ] An enemy that has been shot down cannot be hit again, and falls until it reaches the surface
- [ ] An enemy round takes one armor, resets the chain and gives a moment of safety
- [ ] A barrel roll dodges everything, costs half the bar, and needs half a bar
- [ ] Colliding with an enemy hurts both
- [ ] Each crate has its effect, up to its limit
- [ ] A bomb needs a bomb in stock, and stock refills slowly up to three
- [ ] A bomb near a ship is guided to it and damages it
- [ ] A bomb on open water damages nothing
- [ ] Shells burst where their ring was shown, a second later
- [ ] Wingmen leave one at a time when the player is hit

## Flying

- [ ] The aircraft stays inside its limits
- [ ] Rising ground ahead pushes the aircraft up
- [ ] Flying into a mountain costs armor and throws the aircraft clear

## Game progress

- [ ] A new run starts with full armor and three bombs in the first sector
- [ ] Waves arrive one after another, and later ones join in as the sector goes on
- [ ] Each flight path starts and ends where it should
- [ ] Ships appear only where there is sea room
- [ ] The boss of the sector appears at the end of it
- [ ] Destroying the boss clears enemy fire and leads to the next sector
- [ ] After the last sector comes the first one again, harder
- [ ] Losing the last armor ends the run and keeps the best score
- [ ] Flying again after losing restarts the same sector with no score
- [ ] Pausing freezes everything

## Controls

- [ ] Keys steer, and diagonals are not faster
- [ ] Pitch can be inverted for every kind of control
- [ ] The mouse position sets where the aircraft goes
- [ ] Dragging a finger moves the aircraft by the same distance on every screen shape
- [ ] A gamepad steers, ignores small stick movements, and its buttons act once per press
- [ ] The way the phone is held at take-off is the centre
- [ ] Leaning and tipping the phone steer the same way whichever way round it is held
- [ ] Without a motion sensor, steering falls back to dragging
- [ ] The picture is turned only when a touch device has the wrong shape for the chosen direction
- [ ] Touches land where the finger is when the picture is turned
