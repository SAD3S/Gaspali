import { FlexWidget, ListWidget, SvgWidget, TextWidget } from 'react-native-android-widget';
import type { HexColor } from 'react-native-android-widget';
import { PEPIN_VIEW, pepinShapes, type PepinMood } from '@/art/pepin';
import { artSvg } from '@/art/shapes';
import { TREE_TONES, treeShapes, treeView } from '@/art/tree';
import { palettes } from '@/theme/tokens';
import { formatCount } from '@/domain/progress';
import { treeOf } from '@/domain/tree';
import { TAKE_ACTION, UNDO_ACTION, type WidgetGesture } from './gestures';
import { monthKey, monthName, toSortCount, urgentRows, type UrgentRow, type WidgetSnapshot } from './snapshot';

/** Noms des widgets déclarés dans app.config.ts (plugin react-native-android-widget). */
export const URGENT_WIDGET = 'AConsommerVite';
export const SHOPPING_WIDGET = 'ListeDeCourses';
export const TREE_WIDGET = 'ArbreDuMois';
export const ALL_WIDGETS = [URGENT_WIDGET, SHOPPING_WIDGET, TREE_WIDGET];

type Mode = 'light' | 'dark';
const hex = (c: string) => c as HexColor;
const pepin = (mode: Mode, mood: PepinMood) => artSvg(pepinShapes(mood, palettes[mode].primary), PEPIN_VIEW);

function Frame({ mode, title, subtitle, uri, mood, children }: { mode: Mode; title: string; subtitle: string; uri: string; mood: PepinMood; children: React.ReactNode }) {
  const c = palettes[mode];
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri }}
      style={{ height: 'match_parent', width: 'match_parent', backgroundColor: hex(c.surface), borderRadius: 22, padding: 14, flexDirection: 'column' }}
    >
      <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent', marginBottom: 8 }}>
        <SvgWidget svg={pepin(mode, mood)} style={{ width: 30, height: 30, marginRight: 6 }} />
        <TextWidget text={title} style={{ fontSize: 16, fontWeight: 'bold', color: hex(c.text) }} />
        <FlexWidget style={{ flex: 1 }} />
        <TextWidget text={subtitle} style={{ fontSize: 13, color: hex(c.primaryText) }} />
      </FlexWidget>
      {children}
    </FlexWidget>
  );
}

/** Liste vide : Pépin content, en grand, avec le message. */
function Empty({ mode, text }: { mode: Mode; text: string }) {
  return (
    <FlexWidget style={{ flex: 1, width: 'match_parent', flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
      <SvgWidget svg={pepin(mode, 'joie')} style={{ width: 64, height: 64, marginRight: 10 }} />
      <TextWidget text={text} style={{ fontSize: 15, fontWeight: '600', color: hex(palettes[mode].textSecondary) }} />
    </FlexWidget>
  );
}

function Row({ mode, name, detail, detailColor, uri, button }: { mode: Mode; name: string; detail: string | null; detailColor?: string; uri: string; button?: { label: string; action: string; id: string; hint: string; quiet?: boolean } }) {
  const c = palettes[mode];
  // Le bouton est à côté de la zone qui ouvre l'app, jamais dedans : une touche ne fait qu'une chose.
  return (
    <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent', paddingVertical: button ? 4 : 0, borderBottomWidth: 1, borderBottomColor: hex(c.border) }}>
      <FlexWidget clickAction="OPEN_URI" clickActionData={{ uri }} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', paddingVertical: button ? 8 : 6 }}>
        <FlexWidget style={{ flex: 1 }}>
          <TextWidget text={name} maxLines={1} truncate="END" style={{ fontSize: 14, color: hex(button?.quiet ? c.textSecondary : c.text) }} />
        </FlexWidget>
        {detail ? <TextWidget text={detail} style={{ fontSize: 13, fontWeight: '600', color: hex(detailColor ?? c.textSecondary), marginLeft: 8 }} /> : null}
      </FlexWidget>
      {button ? (
        <FlexWidget
          clickAction={button.action}
          clickActionData={{ id: button.id }}
          accessibilityLabel={button.hint}
          style={{ marginLeft: 10, width: 76, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: hex(button.quiet ? c.surface2 : c.primarySoft) }}
        >
          <TextWidget text={button.label} style={{ fontSize: 13, fontWeight: 'bold', color: hex(button.quiet ? c.text : c.primaryText) }} />
        </FlexWidget>
      ) : null}
    </FlexWidget>
  );
}

function urgentColor(mode: Mode, state: string): string {
  const c = palettes[mode];
  if (state === 'perime') return c.danger;
  if (state === 'urgent') return c.urgent;
  return c.textSecondary;
}

function urgentButton(r: UrgentRow) {
  if (!r.id || !r.action) return undefined;
  if (r.action === 'annuler') return { label: 'Annuler', action: UNDO_ACTION, id: r.id, hint: `${r.name} n’est pas fini`, quiet: true };
  return r.action === 'moins_un'
    ? { label: '−1', action: TAKE_ACTION, id: r.id, hint: `J’en ai pris un : ${r.name}` }
    : { label: 'Fini', action: TAKE_ACTION, id: r.id, hint: `${r.name} : fini` };
}

function Urgent({ snapshot, mode, today, pending }: { snapshot: WidgetSnapshot; mode: Mode; today: Date; pending: WidgetGesture[] }) {
  const rows = urgentRows(snapshot, today, pending);
  const open = rows.filter((r) => r.action !== 'annuler');
  const sort = toSortCount(snapshot, today);
  const uri = 'gaspalli://inventaire';
  return (
    <Frame mode={mode} title="À consommer vite" subtitle={open.length ? String(open.length) : ''} uri={uri} mood={sort.unsafe || open.some((r) => r.state === 'urgent') ? 'oups' : open.length < rows.length ? 'joie' : 'sourire'}>
      {rows.length === 0 && sort.total === 0 ? (
        <Empty mode={mode} text="Rien ne presse." />
      ) : (
        <ListWidget style={{ height: 'match_parent', width: 'match_parent' }}>
          {sort.total > 0 ? (
            <Row
              mode={mode}
              name={`${sort.total} à trier`}
              detail={sort.unsafe ? 'Ne pas manger sans vérifier' : 'À vérifier'}
              detailColor={urgentColor(mode, sort.unsafe ? 'perime' : 'a_verifier')}
              uri="gaspalli://tri"
            />
          ) : null}
          {rows.map((r, i) => (
            <Row
              key={i}
              mode={mode}
              name={r.action === 'moins_un' ? `${r.name} · ${r.left}` : r.name}
              detail={r.action === 'annuler' ? 'Fini' : r.label}
              detailColor={r.action === 'annuler' ? palettes[mode].primaryText : urgentColor(mode, r.state)}
              uri={r.id ? `gaspalli://produit/${r.id}` : uri}
              button={urgentButton(r)}
            />
          ))}
        </ListWidget>
      )}
    </Frame>
  );
}

/** L'arbre du mois, en petit : il pousse sur l'écran d'accueil du téléphone. */
function TreeCard({ snapshot, mode, today }: { snapshot: WidgetSnapshot; mode: Mode; today: Date }) {
  const c = palettes[mode];
  const current = snapshot.tree && snapshot.tree.month === monthKey(today) ? snapshot.tree : { grown: 0, rescued: 0 };
  const tree = treeOf(current.grown, current.rescued);
  const month = monthName(today);
  const grown = formatCount(current.grown);
  const line = current.grown ? `${grown} fini${current.grown > 1 ? 's' : ''}${current.rescued ? ` · ${formatCount(current.rescued)} sauvé${current.rescued > 1 ? 's' : ''}` : ''}` : 'Il attend son premier produit fini';
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: 'gaspalli://progres' }}
      accessibilityLabel={`Ton arbre de ${month} : ${tree.name}. ${line}`}
      style={{ height: 'match_parent', width: 'match_parent', backgroundColor: hex(c.primarySoft), borderRadius: 22, padding: 12, flexDirection: 'column', alignItems: 'center' }}
    >
      <FlexWidget style={{ flex: 1, width: 'match_parent', alignItems: 'center', justifyContent: 'center' }}>
        <SvgWidget svg={artSvg(treeShapes(tree.stage, tree.leaves, tree.apples, TREE_TONES[mode]), treeView(tree.stage))} style={{ width: 'match_parent', height: 'match_parent' }} />
      </FlexWidget>
      <TextWidget text={month.charAt(0).toUpperCase() + month.slice(1)} maxLines={1} style={{ fontSize: 15, fontWeight: 'bold', color: hex(c.text), marginTop: 4 }} />
      <TextWidget text={line} maxLines={2} style={{ fontSize: 12, color: hex(c.primaryText), textAlign: 'center' }} />
    </FlexWidget>
  );
}

function Shopping({ snapshot, mode }: { snapshot: WidgetSnapshot; mode: Mode }) {
  const uri = 'gaspalli://courses';
  const more = snapshot.shoppingTotal - snapshot.shopping.length;
  return (
    <Frame mode={mode} title="Courses" subtitle={snapshot.shoppingTotal ? `${snapshot.shoppingTotal} à acheter` : ''} uri={uri} mood="clin">
      {snapshot.shopping.length === 0 ? (
        <Empty mode={mode} text="La liste est vide." />
      ) : (
        <ListWidget style={{ height: 'match_parent', width: 'match_parent' }}>
          {snapshot.shopping.map((s, i) => (
            <Row key={i} mode={mode} name={s.name} detail={s.detail} uri={uri} />
          ))}
          {more > 0 ? <Row mode={mode} name={`Et ${more} autre${more > 1 ? 's' : ''}…`} detail={null} uri={uri} /> : null}
        </ListWidget>
      )}
    </Frame>
  );
}

/** Rendu d'un widget (clair + sombre : le lanceur choisit selon le thème du téléphone). */
export function renderGaspalliWidget(name: string, snapshot: WidgetSnapshot, today: Date = new Date(), pending: WidgetGesture[] = []) {
  const draw = (mode: Mode) => {
    if (name === SHOPPING_WIDGET) return <Shopping snapshot={snapshot} mode={mode} />;
    if (name === TREE_WIDGET) return <TreeCard snapshot={snapshot} mode={mode} today={today} />;
    return <Urgent snapshot={snapshot} mode={mode} today={today} pending={pending} />;
  };
  return { light: draw('light'), dark: draw('dark') };
}
