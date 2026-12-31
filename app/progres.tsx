import { router } from 'expo-router';
import { ChevronDown, ChevronUp, Share2 } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Pepin } from '@/components/brand/Pepin';
import { BackHeader, BottomSheet, Button, Card, Screen, Text } from '@/components/ui';
import { ACTIVE_DAYS, type Badge } from '@/domain/achievements';
import { getCategory } from '@/domain/categories';
import { formatCount, GRACE_DAYS, rateMissingReason, RESCUE_DAYS, WASTE_CAUSES } from '@/domain/progress';
import { treeOf } from '@/domain/tree';
import { formatEuros } from '@/domain/stats';
import { BadgeMedal, TIER_COLORS, TIER_LABELS } from '@/features/achievements/BadgeMedal';
import { useAuthorName, useMembers } from '@/features/account/hooks';
import { useProgress } from '@/features/achievements/hooks';
import { Progress } from '@/features/achievements/Progress';
import { AppleTree } from '@/features/progress/AppleTree';
import { MonthChart } from '@/features/progress/MonthChart';
import { ShareRecap } from '@/features/progress/ShareRecap';
import { updateSettings, useSettings } from '@/features/settings/settings';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, MIN_TOUCH, radius } from '@/theme/tokens';

const FORMULAS: [string, string][] = [
  ['Produits mangés', `Finis ÷ (finis + perdus + dépassés sans réponse depuis plus de ${GRACE_DAYS} jours). Une part compte pour une part : un yaourt sur quatre, c’est un quart de produit.`],
  ['Sauvés de justesse', `Mangés ou congelés dans les ${RESCUE_DAYS} derniers jours d’une date connue. Une date estimée ne compte pas.`],
  ['Montants', 'Prix payé × part mangée ou jetée. « ≈ » : prix moyen du type de produit, faute de prix indiqué.'],
  ['Perdus', 'Comptés au mois de leur date, même si tu les tries plus tard.'],
];

/** Progrès : le mois, les causes, l'évolution, la régularité, le défi et les badges. Un seul endroit. */
export default function Progres() {
  const { colors } = useTheme();
  const { regularity, challenge, badges, unlocked, months, overdue, ready } = useProgress();
  const { recapSeen, numbersNotice, seenBadges, loaded } = useSettings();
  const members = useMembers();
  const nameOf = useAuthorName();
  const [selected, setSelected] = useState(5);
  const [how, setHow] = useState(false);
  const [open, setOpen] = useState<Badge | null>(null);
  const [sharing, setSharing] = useState(false);
  const m = months[selected]!;
  const missing = rateMissingReason(m);
  const tree = treeOf(m.grown, m.rescued);
  const isCurrent = selected === 5;
  // À plusieurs : ce que chacun a apporté, sans classement.
  const shares = members.filter((p) => challenge.by[p.userId]).map((p) => `${nameOf(p.userId) === 'toi' ? 'toi' : p.displayName} ${formatCount(challenge.by[p.userId]!)}`);
  const together = members.length > 1 && shares.length ? shares.join(' · ') : null;
  const topCause = m.causes[0] ? WASTE_CAUSES.find((c) => c.id === m.causes[0]!.cause) : undefined;
  const causeMax = Math.max(1, ...m.causes.map((c) => c.count));

  // Bilan du mois dernier : le rappel de l'accueil disparaît une fois cet écran ouvert.
  const last = months[4]!.start;
  const lastKey = `${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, '0')}`;
  useEffect(() => {
    if (loaded && recapSeen !== lastKey) updateSettings({ recapSeen: lastKey });
  }, [loaded, recapSeen, lastKey]);

  return (
    <Screen>
      <BackHeader title="Progrès" />

      {ready && numbersNotice !== 'vu' && seenBadges !== null && (
        <Card style={{ gap: 10 }}>
          <View style={styles.row}>
            <Pepin size={56} mood="clin" />
            <Text variant="body" style={styles.flex}>
              J’ai refait mes calculs. Avant, les produits dépassés oubliés ne comptaient pas : certains chiffres et badges baissent, mais ils sont vrais.
            </Text>
          </View>
          <Button label="Compris" variant="soft" onPress={() => updateSettings({ numbersNotice: 'vu' })} />
        </Card>
      )}

      <View style={[styles.treeCard, { backgroundColor: colors.primarySoft }]}>
        <AppleTree tree={tree} size={190} label={`Arbre du mois : ${tree.name}`} />
        <Text variant="title2" accessibilityRole="header" style={styles.center}>{tree.name.charAt(0).toUpperCase() + tree.name.slice(1)}</Text>
        <Text variant="body" style={styles.center}>
          {!isCurrent ? `Ton arbre de ${m.long}.` : tree.next ? `Encore ${tree.next.missing} produit${tree.next.missing > 1 ? 's' : ''} fini${tree.next.missing > 1 ? 's' : ''} pour ${tree.next.name}.` : 'Il a fini de grandir. Un autre sera planté le mois prochain.'}
        </Text>
        {isCurrent && tree.next && <View style={styles.treeBar}><Progress value={tree.progress} track={colors.surface} /></View>}
        <Text variant="label" tone="primary" style={styles.center}>Une pomme par produit sauvé de justesse. Rien ne le fait rétrécir.</Text>
      </View>

      <Card style={{ gap: 14 }}>
        <Text variant="overline" tone="secondary">{isCurrent ? 'Ce mois-ci' : m.long}</Text>
        {m.rate !== null ? (
          <View accessible accessibilityLabel={`${m.rate} % de tes produits mangés`}>
            <Text style={[styles.hero, { color: colors.text }]}>{m.rate} %</Text>
            <Text variant="body" tone="secondary">de tes produits mangés</Text>
          </View>
        ) : (
          <View style={styles.row}>
            <Pepin size={64} mood="sourire" />
            <Text variant="bodyStrong" style={styles.flex}>{missing}</Text>
          </View>
        )}
        {isCurrent && overdue.length > 0 && <Button label={`Trier ${overdue.length} produit${overdue.length > 1 ? 's' : ''}`} onPress={() => router.push('/tri')} />}
        <View style={styles.row}>
          <Kpi label="Finis" value={formatCount(m.eaten)} />
          <Kpi label="Perdus" value={formatCount(m.wasted)} />
          <Kpi label="De justesse" value={formatCount(m.rescued)} />
        </View>
        {(m.rescuedValue > 0 || m.wastedValue > 0) && (
          <View style={{ gap: 6 }}>
            <Line label="Sauvé de justesse" value={`${m.rescuedEstimated ? '≈ ' : ''}${formatEuros(m.rescuedValue)}`} />
            <Line label="Perdu" value={`${m.wastedEstimated ? '≈ ' : ''}${formatEuros(m.wastedValue)}`} />
          </View>
        )}
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: how }} onPress={() => setHow(!how)} style={styles.how}>
          <Text variant="label" tone="primary" style={styles.bold}>Comment c’est calculé ?</Text>
          {how ? <ChevronUp size={18} color={colors.primaryText} /> : <ChevronDown size={18} color={colors.primaryText} />}
        </Pressable>
        {how && FORMULAS.map(([t, d]) => (
          <View key={t} style={{ gap: 2 }}>
            <Text variant="label" style={styles.bold}>{t}</Text>
            <Text variant="label" tone="secondary">{d}</Text>
          </View>
        ))}
        {m.rate !== null && <Button label="Partager ce mois" variant="soft" icon={<Share2 size={18} color={colors.primaryText} />} onPress={() => setSharing(true)} />}
      </Card>

      {m.wasted > 0 && (
        <Card style={{ gap: 12 }}>
          <Text variant="bodyStrong" accessibilityRole="header">Pourquoi ça se perd</Text>
          {m.causes.map((c) => (
            <Bar key={c.cause} label={WASTE_CAUSES.find((x) => x.id === c.cause)!.label} detail={String(c.count)} value={c.count / causeMax} />
          ))}
          {m.unexplained > 0 && (
            <Text variant="label" tone="secondary">
              {m.unexplained} sans raison notée. Quand tu jettes, une touche suffit pour la dire.
            </Text>
          )}
          {topCause && (
            <View style={[styles.tip, { backgroundColor: colors.primarySoft }]}>
              <Text variant="label" tone="primary" style={styles.bold}>À essayer</Text>
              <Text variant="body">{topCause.tip}</Text>
            </View>
          )}
          {m.byCategory.length > 0 && (
            <Text variant="label" tone="secondary">
              Surtout : {m.byCategory.slice(0, 3).map((c) => `${getCategory(c.category).label.toLowerCase()} (${c.count})`).join(', ')}.
            </Text>
          )}
        </Card>
      )}

      <Card style={{ gap: 12 }}>
        <Text variant="title2" accessibilityRole="header">Ton verger</Text>
        <View style={styles.orchard}>
          {months.map((x, i) => (
            <Pressable
              key={x.start.getTime()}
              accessibilityRole="button"
              accessibilityState={{ selected: i === selected }}
              accessibilityLabel={`${x.long} : ${treeOf(x.grown, x.rescued).name}`}
              onPress={() => setSelected(i)}
              style={[styles.plot, i === selected && { backgroundColor: colors.primarySoft }]}
            >
              <AppleTree tree={treeOf(x.grown, x.rescued)} size={46} />
              <Text variant="label" tone={i === selected ? 'primary' : 'secondary'} style={i === selected && styles.bold}>{x.short}</Text>
            </Pressable>
          ))}
        </View>
        <MonthChart months={months} selected={selected} onSelect={setSelected} />
      </Card>

      <Card style={{ gap: 12 }}>
        <View style={styles.row}>
          <View style={styles.flex}>
            <Text variant="bodyStrong">
              {regularity.current > 0 ? `${regularity.current} semaine${regularity.current > 1 ? 's' : ''} à jour` : 'Ta régularité commence cette semaine'}
            </Text>
            <Text variant="label" tone="secondary">
              {regularity.joker ? 'Une semaine manquée a été pardonnée.' : `${ACTIVE_DAYS} jours avec un geste suffisent : ajouter, finir, congeler ou jeter.`}
            </Text>
          </View>
          <View style={styles.dots} accessible accessibilityLabel={`${regularity.daysThisWeek} jour sur ${ACTIVE_DAYS} cette semaine`}>
            {Array.from({ length: ACTIVE_DAYS }, (_, i) => (
              <View key={i} style={[styles.dot, { backgroundColor: i < regularity.daysThisWeek ? colors.primary : colors.surface2 }]} />
            ))}
          </View>
        </View>
        <View style={[styles.divider, { backgroundColor: colors.border }]} />
        <Text variant="overline" tone="secondary">{members.length > 1 ? 'Défi du foyer cette semaine' : 'Défi de la semaine'}</Text>
        <Text variant="bodyStrong">{challenge.title}</Text>
        <Text variant="body" tone="secondary">{challenge.description}</Text>
        <Progress value={challenge.current / challenge.target} />
        {together && <Text variant="label" tone="secondary">Ensemble : {together}</Text>}
        <View style={styles.row}>
          <Text variant="label" tone={challenge.done ? 'primary' : 'default'} style={[styles.bold, styles.flex]}>{challenge.done ? 'Défi réussi !' : challenge.progressLabel}</Text>
          {!challenge.done && <Text variant="label" tone="secondary">encore {challenge.daysLeft} jour{challenge.daysLeft > 1 ? 's' : ''}</Text>}
        </View>
      </Card>

      <Text variant="title2" accessibilityRole="header">Badges · {unlocked} sur {badges.length}</Text>
      <View style={styles.grid}>
        {badges.map((b) => (
          <Pressable
            key={b.id}
            accessibilityRole="button"
            accessibilityLabel={`${b.title}, ${b.unlocked ? 'débloqué' : `verrouillé, ${b.current} sur ${b.target}`}`}
            onPress={() => setOpen(b)}
            style={[styles.cell, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <BadgeMedal icon={b.icon} tier={b.tier} unlocked={b.unlocked} />
            <Text variant="label" style={[styles.bold, styles.center]} numberOfLines={2}>{b.title}</Text>
          </Pressable>
        ))}
      </View>

      <BottomSheet visible={open !== null} onClose={() => setOpen(null)}>
        {open && (
          <View style={{ gap: 12, alignItems: 'center' }}>
            <BadgeMedal icon={open.icon} tier={open.tier} unlocked={open.unlocked} size={96} />
            <Text variant="title2" style={styles.center}>{open.title}</Text>
            <Text variant="label" style={[styles.bold, { color: TIER_COLORS[open.tier] }]}>{TIER_LABELS[open.tier]}</Text>
            <Text variant="body" tone="secondary" style={styles.center}>{open.description}</Text>
            {open.unlocked ? (
              <Text variant="bodyStrong" tone="primary">Débloqué !</Text>
            ) : (
              <View style={{ alignSelf: 'stretch', gap: 6 }}>
                <Progress value={open.current / open.target} />
                <Text variant="label" tone="secondary" style={styles.center}>{open.current} / {open.target}</Text>
              </View>
            )}
            <Button label="Fermer" variant="outline" onPress={() => setOpen(null)} style={{ alignSelf: 'stretch' }} />
          </View>
        )}
      </BottomSheet>
      <BottomSheet visible={sharing && m.rate !== null} onClose={() => setSharing(false)}>
        <ShareRecap month={m} />
      </BottomSheet>
    </Screen>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.flex} accessible accessibilityLabel={`${label} : ${value}`}>
      <Text variant="title2" style={styles.num}>{value}</Text>
      <Text variant="label" tone="secondary">{label}</Text>
    </View>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text variant="body" tone="secondary" style={styles.flex}>{label}</Text>
      <Text variant="body" style={[styles.bold, styles.num]}>{value}</Text>
    </View>
  );
}

function Bar({ label, detail, value }: { label: string; detail: string; value: number }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 6 }} accessible accessibilityLabel={`${label} : ${detail}`}>
      <Line label={label} value={detail} />
      <View style={[styles.track, { backgroundColor: colors.surface2 }]}>
        <View style={[styles.track, { width: `${value * 100}%`, backgroundColor: colors.chartWasted }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bold: { fontFamily: fonts.bodyBold },
  center: { textAlign: 'center' },
  num: { fontVariant: ['tabular-nums'] },
  treeCard: { borderRadius: 30, padding: 18, gap: 8, alignItems: 'center' },
  treeBar: { alignSelf: 'stretch', paddingHorizontal: 24 },
  orchard: { flexDirection: 'row' },
  plot: { flex: 1, alignItems: 'center', borderRadius: 16, paddingVertical: 6 },
  hero: { fontFamily: fonts.title, fontSize: 52, lineHeight: 60 },
  how: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: MIN_TOUCH },
  tip: { borderRadius: 16, padding: 12, gap: 2 },
  track: { height: 8, borderRadius: radius.chip, overflow: 'hidden' },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 14, height: 14, borderRadius: 7 },
  divider: { height: StyleSheet.hairlineWidth },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cell: { width: '31%', flexGrow: 1, alignItems: 'center', gap: 8, borderRadius: 20, paddingVertical: 14, paddingHorizontal: 8 },
});
