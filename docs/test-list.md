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
- [x] Only the island types of the current mission appear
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
- [x] Aircraft get tougher in later missions and tours, except the basic Zero
- [x] A hit makes an enemy flash

## Flying

- [x] The aircraft stays inside its limits
- [x] Rising ground ahead pushes the aircraft up
- [x] Flying into a mountain costs armor and throws the aircraft clear
- [x] Behind the title, the aircraft flies by itself over any mountain
- [x] An upright picture has a narrower flying area

## Game progress

- [x] A new run starts with full armor and three bombs in the first mission
- [x] Waves arrive one after another, and later ones join in as the mission goes on
- [x] Each flight path starts and ends where it should
- [x] Ships appear only where there is sea room
- [x] The boss of a mission appears at the end of it
- [x] No new wave comes just before the boss
- [x] Bosses stay in front, sweep from side to side, shoot, and call for help
- [x] The aircraft slows down for a ship boss, and bombs load faster
- [x] Losing the last armor ends the run and keeps the best score
- [x] Each campaign, mission and tour is harder than the one before
- [x] Flying again without a safe point starts the same mission over
- [x] Pausing freezes everything
- [x] The sky is empty once a run is over

## Missions and safe points

- [x] There are four campaigns, and every mission has a name of its own, a goal, pay, and islands that suit its land
- [x] A mission that asks for a number of aircraft is won once that many are shot down
- [x] A mission that asks for ground or sea targets keeps sending them, and is won once enough are destroyed
- [x] A mission that asks for a place to be reached is won there
- [x] A mission with a boss is won by destroying it
- [x] Nothing can hurt the player once the mission is won
- [x] The way of a large ship or a train is free of mountains, also after a safe point
- [x] A mission cannot be won while going down
- [x] Hired wingmen come back at safe points
- [x] Columns of vehicles stay clear of mountains
- [x] Winning ends in a report
- [x] A mission has two safe points on the way, announced as they are passed
- [x] Flying again after losing starts from the last safe point, with full armor and the guns and the progress of that moment
- [x] Starting a mission from the beginning forgets its safe point
- [x] Winning a mission forgets its safe point
- [x] Choosing another mission shows its land behind the menu
- [x] The first mission of a flight already has land in sight

## Money and the workshop

- [x] Destroyed enemies earn money, which is kept at a safe point and lost when shot down before one
- [x] A won mission pays, and pays more for taking fewer hits
- [x] Flying a mission again pays a third, and keeps the better medal
- [x] An upgrade costs money, gets dearer with each level, and stops at the last one
- [x] Nothing can be bought without enough money
- [x] Each upgrade changes the aircraft: steering, armor, guns, bombs, rolls and wingmen

## The way through the campaigns

- [x] Missions open one after another, and the next campaign opens after two missions
- [x] The next mission to fly is the one with a safe point, or else the first that is not won
- [x] After the last mission a harder tour can begin, which keeps the money and the upgrades
- [x] What was saved is read back, and damaged or missing values fall back to a new start

## Flying over land

- [x] There is no sea in the jungle and the desert
- [x] Dunes are low ridges with one gentle and one steep side, and every desert mission has them
- [x] Over land there are vehicles instead of ships
- [x] What falls on land raises dust and no splash
- [x] Mountains made for land: table mountains, towers and sharp peaks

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

## Europe

- [x] A coast has deep water on one side, then a beach, then higher ground, all along the flight
- [x] Cliffs rise steeply behind the beach, and a coast without cliffs stays low
- [x] The coast comes towards the player at the speed of the flight, on the side the mission asks for
- [x] Sea stacks and hills are islands like the others, and stay off a road or a coast
- [x] Buildings always stand in the same places, off the roads and out of the river
- [x] Whatever stands where the player can fly is lower than the lowest flying height
- [x] Every village has one church, and so has every quarter of a town
- [x] There is open country between two towns
- [x] Vehicles drive on the roads
- [x] Europe is open from the start, and its campaigns open one after another
- [x] Campaigns get harder within each theatre
- [x] The way of a battleship is clear of the coast
- [x] The sea is on the left and the land on the right in every coast mission
- [x] Hills in Normandy are wide, round and close together, on both sides of a flat valley with the road
- [x] The hills come towards the player at the speed of the flight

## Lower mountains and bigger islands

- [x] No mountain is much higher than the aircraft can fly
- [x] Islands in the sea are much wider than mountains on land

## Towns that look grown

- [x] Streets wind, and never touch each other
- [x] Houses follow their street, and differ a lot in size
- [x] Houses stay off the streets, out of the rivers and parks, and do not overlap
- [x] There are parks, and a church in every town
- [x] Rivers cross the way, and every street crosses them on a bridge
- [x] Vehicles follow the bends of the main street

## Cliffs that look weathered

- [x] The edge of a cliff rises and falls, and valleys come down to the beach
- [x] A wall is steep in some places and broken into ledges or slopes in others
- [x] The foot and the top of a wall do not follow the same line
