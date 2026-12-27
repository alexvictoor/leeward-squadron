/* Everything on the panel over the picture: the title, the map of the campaigns, the workshop and the reports. */
import { BOSS_NAMES } from '../game/bosses';
import {
  allWon,
  fitting,
  isOpen,
  type Medal,
  nextMission,
  priceOf,
  PRICES,
  type Upgrade,
  UPGRADES,
} from '../game/career';
import { CAMPAIGNS, type Mission, missionOf, MISSIONS, placeOf } from '../game/missions';
import type { Game } from '../game/state';
import { element } from '../page';

/** `home` is whatever the state of the flight calls for: the title, a pause or a report. */
export type Page = 'home' | 'map' | 'shop';

/** What the main button does. */
export type Go = 'fly' | 'resume' | 'again' | 'next' | 'tour' | 'back';

export interface MenuActions {
  choose: (stage: number) => void;
  buy: (upgrade: Upgrade) => void;
}

export const dollars = (amount: number) => `$${Math.floor(amount).toLocaleString('en')}`;

/** What to do in a mission, in a few words. */
export function task({ goal, sea }: Mission): string {
  switch (goal.type) {
    case 'boss':
      return `Destroy the ${BOSS_NAMES[goal.boss].toLowerCase()}`;
    case 'down':
      return `Shoot down ${goal.count} aircraft`;
    case 'strike':
      return `Destroy ${goal.count} ${sea ? 'ships' : 'vehicles'}`;
    case 'reach':
      return `Get through, ${goal.distance / 1000} km`;
  }
}

const MEDAL_NAMES: Record<Medal, string> = { bronze: 'Bronze', silver: 'Silver', gold: 'Gold' };

type Fitting = ReturnType<typeof fitting>;
const percent = (share: number) => `+${Math.round((share - 1) * 100)}%`;
const WARES: Record<Upgrade, { name: string; now: (f: Fitting, level: number) => string }> = {
  armor: { name: 'Armor', now: (f) => `Takes ${f.armor} hits` },
  guns: { name: 'Guns', now: (f) => `Damage ${percent(f.bullet)}` },
  engine: { name: 'Engine', now: (f) => `Steering speed ${percent(f.agility)}` },
  bombs: { name: 'Bomb racks', now: (f) => `Carries ${f.bombs}, one loads in ${f.loading.toFixed(1)} s` },
  roll: { name: 'Ailerons', now: (f) => `Rolls recover ${percent(f.stunt / 9)}` },
  wingmen: {
    name: 'Wingmen',
    now: (_, level) => (level ? 'Two join at take-off and safe points' : 'Fly with a crate only'),
  },
};

function make(tag: string, className = '', text = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

export class Menu {
  page: Page = 'home';
  go: Go = 'fly';

  constructor(
    private readonly game: Game,
    private readonly actions: MenuActions,
  ) {}

  show(page = this.page) {
    this.page = page;
    const { run, career } = this.game,
      { mode } = run;
    const home = page === 'home';
    element('panel').dataset.view = home ? mode : page;
    const view = home ? this.home() : page === 'map' ? this.map() : this.shop();
    element('ttl').textContent = view.title;
    element('msg').textContent = view.text;
    this.go = view.go;
    const go = element<HTMLButtonElement>('go');
    go.textContent = view.label;
    go.disabled = view.closed ?? false;
    element('view').replaceChildren(...(view.content ?? []));
    element('money').textContent = dollars(career.money);
    element('money').hidden = home && mode === 'title' && isNew(this.game);
    element('again').hidden = !view.over;
    element('again').textContent = view.over ?? '';
    element('toMap').hidden = !home;
    element('toMap').textContent = mode === 'pause' ? 'Leave mission' : 'Campaigns';
    element('toShop').hidden = !home || mode === 'pause';
    element('setup').hidden = !home || (mode !== 'title' && mode !== 'pause');
    const flying = mode === 'play' || mode === 'dying';
    document.body.classList.toggle('play', flying);
    element('panel').scrollTop = 0;
  }

  private home(): View {
    const { run, career } = this.game,
      mission = missionOf(run),
      { safe } = career,
      score = Math.floor(run.score).toLocaleString('en');
    switch (run.mode) {
      case 'pause':
        return {
          title: 'Paused',
          text: `${mission.name}. ${task(mission)}. ${run.cash ? `${dollars(run.cash)} is not safe yet.` : ''}`,
          go: 'resume',
          label: 'Resume',
        };
      case 'over':
        return {
          title: 'Shot down',
          text: `${run.lost ? `${dollars(run.lost)} went down with you. ` : ''}Score ${score}, best ${Math.floor(run.best).toLocaleString('en')}.`,
          go: 'again',
          label: safe?.mission === mission.id ? 'Fly on from safe point' : `Fly again from ${mission.name}`,
        };
      case 'won':
        return this.report();
      default:
        return {
          title: 'Leeward Squadron',
          text: isNew(this.game)
            ? 'The Second World War, 1943 to 1945. Take a Navy fighter through four campaigns in the Pacific and three in Europe.'
            : `${safe ? `Safe point ${safe.point} of 2 in ` : 'Next mission: '}${mission.name}. ${task(mission)}.`,
          go: allWon(career) ? 'tour' : 'fly',
          label: allWon(career)
            ? `Start tour ${career.tour + 2}`
            : isNew(this.game)
              ? 'Take off'
              : 'Continue',
        };
    }
  }

  private report(): View {
    const { run, career } = this.game,
      { medal, cash, pay } = run.result!;
    const next = MISSIONS[nextMission(career)],
      done = allWon(career);
    const line = (name: string, value: string) => {
      const row = make('div', 'line');
      row.append(make('span', '', name), make('b', 'num', value));
      return row;
    };
    const top = make('div', 'award');
    top.append(
      make('i', `medal ${medal}`),
      make('span', '', `${MEDAL_NAMES[medal]}, hit ${run.hits === 1 ? 'once' : `${run.hits} times`}`),
    );
    const list = make('div', 'lines');
    list.append(
      top,
      line('Earned since the last safe point', dollars(cash)),
      line('Mission pay', dollars(pay)),
    );
    return {
      title: done ? 'The sky is clear' : 'Mission complete',
      text: done
        ? 'Every campaign is won. Another tour starts over against a stronger enemy. You keep your money and your aircraft.'
        : `Next: ${next.name}. ${task(next)}.`,
      go: done ? 'tour' : 'next',
      label: done ? `Start tour ${career.tour + 2}` : `Fly ${next.name}`,
      content: [list],
    };
  }

  private map(): View {
    const { run, career } = this.game,
      { safe, medals } = career,
      mission = missionOf(run),
      { campaign } = placeOf(run.stage);
    const list = make('div', 'missions'),
      theatres: HTMLElement[] = [];
    CAMPAIGNS.forEach((one, i) => {
      if (one.theatre !== CAMPAIGNS[i - 1]?.theatre)
        theatres.push(make('h2', '', one.theatre), make('div', 'tabs'));
      const first = MISSIONS.indexOf(one.missions[0]),
        won = one.missions.filter(({ id }) => id in medals).length;
      const tab = this.choice(one.name, isOpen(career, first) ? `${won} of 4 won` : 'Locked', i === campaign);
      const target = one.missions.findIndex(({ id }) => !(id in medals));
      tab.addEventListener('click', () => this.actions.choose(first + Math.max(target, 0)));
      theatres.at(-1)!.append(tab);
    });
    CAMPAIGNS[campaign].missions.forEach((one) => {
      const stage = MISSIONS.indexOf(one),
        medal = medals[one.id];
      const state = !isOpen(career, stage)
        ? 'Locked'
        : medal
          ? MEDAL_NAMES[medal]
          : safe?.mission === one.id
            ? 'Safe point'
            : 'Open';
      const button = this.choice(one.name, state, stage === run.stage);
      if (medal) button.prepend(make('i', `medal ${medal}`));
      button.addEventListener('click', () => this.actions.choose(stage));
      list.append(button);
    });
    const open = isOpen(career, run.stage),
      saved = safe?.mission === mission.id;
    const warning =
      open && safe && !saved
        ? ` Taking off gives up your safe point in ${MISSIONS.find(({ id }) => id === safe.mission)!.name}.`
        : '';
    return {
      title: mission.name,
      text: open
        ? `${mission.brief}. ${task(mission)}. Pays ${dollars(mission.pay)}.${warning}`
        : placeOf(run.stage).place === 0
          ? `Win two missions of ${CAMPAIGNS[campaign - 1].name} to open this campaign.`
          : 'Win the mission before this one first.',
      go: 'fly',
      label: saved ? 'Fly on from safe point' : 'Take off',
      closed: !open,
      over: saved ? 'Start over' : undefined,
      content: [...theatres, list],
    };
  }

  private choice(name: string, state: string, chosen: boolean) {
    const button = make('button', 'choice');
    if (state === 'Locked') button.classList.add('locked');
    button.setAttribute('aria-pressed', String(chosen));
    const text = make('span');
    text.append(make('b', '', name), make('small', '', state));
    button.append(text);
    return button;
  }

  private shop(): View {
    const { career } = this.game,
      list = make('div', 'wares');
    for (const upgrade of UPGRADES) {
      const { name, now } = WARES[upgrade],
        level = career.upgrades[upgrade],
        price = priceOf(career, upgrade);
      const row = make('div', 'ware'),
        text = make('div'),
        pips = make('span', 'pips');
      for (let i = 0; i < PRICES[upgrade].length; i++) pips.append(make('i', i < level ? 'on' : ''));
      const heading = make('b', '', name);
      heading.append(pips);
      const better = { ...career, upgrades: { ...career.upgrades, [upgrade]: level + 1 } };
      text.append(heading, make('small', '', level ? now(fitting(career), level) : 'Standard'));
      if (price !== null) text.append(make('small', 'next', `Next: ${now(fitting(better), level + 1)}`));
      const button = make('button', 'num', price === null ? 'Full' : dollars(price)) as HTMLButtonElement;
      button.dataset.buy = upgrade;
      button.disabled = price === null || price > career.money;
      button.setAttribute(
        'aria-label',
        price === null ? `${name} is complete` : `Buy ${name} for ${dollars(price)}`,
      );
      button.addEventListener('click', () => this.actions.buy(upgrade));
      row.append(text, button);
      list.append(row);
    }
    return {
      title: 'Workshop',
      text: 'Safe points and finished missions pay you. What you fit here stays for good.',
      go: 'back',
      label: 'Done',
      content: [list],
    };
  }
}

interface View {
  title: string;
  text: string;
  go: Go;
  /** On the main button. */
  label: string;
  /** The main button does nothing yet. */
  closed?: boolean;
  /** Offer to begin the mission from its start, with this label. */
  over?: string;
  content?: HTMLElement[];
}

const isNew = ({ career }: Game) =>
  !career.safe && !career.money && !career.tour && !Object.keys(career.medals).length;
