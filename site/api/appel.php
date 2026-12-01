<?php
/** BOXIBY — API appels : journal (SIM + application) et signalisation des appels internet (WebRTC). */
declare(strict_types=1);
require __DIR__ . '/../config.php';

$action = $_GET['action'] ?? '';
$pdo = db();
$d = input();

/** Identité de la personne qui parle à l'API : admin ou livreur (session), client (jeton de suivi). */
function appel_identite(PDO $pdo, array $d): ?array
{
    if ($me = admin_me()) {
        return ['role' => 'admin', 'uid' => (int)$me['id'], 'nom' => trim($me['prenom'] . ' ' . $me['nom']), 'commande_id' => null];
    }
    if ($me = livreur_me()) {
        return ['role' => 'livreur', 'uid' => (int)$me['uid'], 'nom' => trim($me['prenom'] . ' ' . $me['nom']), 'commande_id' => null];
    }
    $t = preg_replace('/[^a-f0-9]/', '', (string)($d['t'] ?? $_GET['t'] ?? ''));
    if ($t !== '') {
        $st = $pdo->prepare("SELECT c.id AS commande_id, c.client_tel, u.id AS uid, u.prenom, u.nom
                             FROM commandes c LEFT JOIN utilisateurs u ON u.telephone=c.client_tel AND u.role='client'
                             WHERE c.token=?");
        $st->execute([$t]);
        if ($r = $st->fetch()) {
            return ['role' => 'client', 'uid' => $r['uid'] ? (int)$r['uid'] : null,
                    'nom' => trim(($r['prenom'] ?? '') . ' ' . ($r['nom'] ?? '')) ?: 'Client',
                    'commande_id' => (int)$r['commande_id']];
        }
    }
    return null;
}

/** Le destinataire de l'appel $a correspond-il à mon identité ? */
function appel_pour_moi(array $a, array $moi): bool
{
    if ($a['vers_role'] !== $moi['role']) return false;
    if ($moi['role'] === 'client') {
        return isset($moi['commande_id']) && (int)$a['commande_id'] === (int)$moi['commande_id'];
    }
    if ($moi['role'] === 'admin') return $a['vers_user_id'] === null || (int)$a['vers_user_id'] === $moi['uid'];
    return $a['vers_user_id'] !== null && (int)$a['vers_user_id'] === $moi['uid'];
}

/** Côté WebRTC de l'appelant : 'de' si j'ai émis l'appel, sinon 'vers'. */
function appel_cote(PDO $pdo, int $id, array $moi): ?string
{
    $st = $pdo->prepare("SELECT de_role, de_user_id, commande_id FROM appels WHERE id=?");
    $st->execute([$id]);
    if (!$a = $st->fetch()) return null;
    if ($a['de_role'] === $moi['role'] && (int)$a['de_user_id'] === (int)($moi['uid'] ?? -1)) return 'de';
    return appel_pour_moi($a, $moi) ? 'vers' : null;
}

try {
    switch ($action) {

    case 'journaler': {          // appel SIM : simple ligne de journal
        $moi = appel_identite($pdo, $d);
        if (!$moi) json_out(['error' => 'Non identifié.'], 401);
        $cmd = isset($d['commande_id']) && $d['commande_id'] !== '' ? (int)$d['commande_id'] : $moi['commande_id'];
        $st = $pdo->prepare("INSERT INTO appels (commande_id,de_role,de_nom,de_user_id,vers_role,vers_user_id,canal,statut,pos_lat,pos_lng)
                             VALUES (?,?,?,?,?,?,'sim','terminee',?,?)");
        $st->execute([$cmd, $moi['role'], mb_substr($moi['nom'], 0, 120), $moi['uid'],
                      in_array(($d['vers_role'] ?? ''), ['client', 'livreur', 'admin'], true) ? $d['vers_role'] : 'admin',
                      isset($d['vers_user_id']) && $d['vers_user_id'] !== '' ? (int)$d['vers_user_id'] : null,
                      isset($d['lat']) && $d['lat'] !== '' ? (float)$d['lat'] : null,
                      isset($d['lng']) && $d['lng'] !== '' ? (float)$d['lng'] : null]);
        json_out(['ok' => true]);
    }

    case 'offrir': {             // appel via application : création + offre SDP
        $moi = appel_identite($pdo, $d);
        if (!$moi) json_out(['error' => 'Non identifié.'], 401);
        $versRole = (string)($d['vers_role'] ?? '');
        if (!in_array($versRole, ['client', 'livreur', 'admin'], true) || $versRole === $moi['role']) {
            json_out(['error' => 'Destinataire invalide.'], 422);
        }
        $pdo->exec("UPDATE appels SET statut='manque' WHERE statut='sonne' AND cree_le < (NOW() - INTERVAL 90 SECOND)");
        $cmd = isset($d['commande_id']) && $d['commande_id'] !== '' ? (int)$d['commande_id'] : $moi['commande_id'];
        $st = $pdo->prepare("INSERT INTO appels (commande_id,de_role,de_nom,de_user_id,vers_role,vers_user_id,canal,statut,offre,pos_lat,pos_lng)
                             VALUES (?,?,?,?,?,?,'application','sonne',?,?,?)");
        $st->execute([$cmd, $moi['role'], mb_substr($moi['nom'], 0, 120), $moi['uid'], $versRole,
                      isset($d['vers_user_id']) && $d['vers_user_id'] !== '' ? (int)$d['vers_user_id'] : null,
                      (string)($d['offre'] ?? ''),
                      isset($d['lat']) && $d['lat'] !== '' ? (float)$d['lat'] : null,
                      isset($d['lng']) && $d['lng'] !== '' ? (float)$d['lng'] : null]);
        json_out(['ok' => true, 'id' => (int)$pdo->lastInsertId()]);
    }

    case 'sonner': {             // polling : y a-t-il un appel entrant pour moi ?
        $moi = appel_identite($pdo, $d);
        if (!$moi) json_out(['appel' => null]);
        if ($moi['role'] === 'client') {
            $st = $pdo->prepare("SELECT id, de_role, de_nom, commande_id, offre FROM appels
                                 WHERE vers_role='client' AND statut='sonne' AND cree_le >= (NOW() - INTERVAL 90 SECOND)
                                   AND (commande_id=? OR (vers_user_id IS NOT NULL AND vers_user_id=?))
                                 ORDER BY id DESC LIMIT 1");
            $st->execute([$moi['commande_id'], $moi['uid'] ?? 0]);
        } elseif ($moi['role'] === 'admin') {
            $st = $pdo->prepare("SELECT id, de_role, de_nom, commande_id, offre FROM appels
                                 WHERE vers_role='admin' AND vers_user_id IS NULL AND statut='sonne'
                                   AND cree_le >= (NOW() - INTERVAL 90 SECOND) ORDER BY id DESC LIMIT 1");
            $st->execute();
        } else {
            $st = $pdo->prepare("SELECT id, de_role, de_nom, commande_id, offre FROM appels
                                 WHERE vers_role='livreur' AND vers_user_id=? AND statut='sonne'
                                   AND cree_le >= (NOW() - INTERVAL 90 SECOND) ORDER BY id DESC LIMIT 1");
            $st->execute([$moi['uid']]);
        }
        $a = $st->fetch() ?: null;
        if ($a) $a['id'] = (int)$a['id'];
        json_out(['appel' => $a]);
    }

    case 'etat': {               // polling pendant l'appel : statut, réponse SDP et candidats ICE de l'autre côté
        $moi = appel_identite($pdo, $d);
        $id = (int)($d['id'] ?? 0);
        $cote = $moi ? appel_cote($pdo, $id, $moi) : null;
        if (!$cote) json_out(['error' => 'Appel introuvable.'], 404);
        $st = $pdo->prepare("SELECT statut, reponse FROM appels WHERE id=?");
        $st->execute([$id]);
        $a = $st->fetch();
        $c = $pdo->prepare("SELECT donnee FROM appels_candidats WHERE appel_id=? AND cote<>? ORDER BY id");
        $c->execute([$id, $cote]);
        json_out(['statut' => $a['statut'], 'reponse' => $a['reponse'],
                  'candidats' => array_map(fn($x) => json_decode($x['donnee'], true), $c->fetchAll())]);
    }

    case 'repondre': {           // décrocher : réponse SDP
        $moi = appel_identite($pdo, $d);
        $id = (int)($d['id'] ?? 0);
        if (!$moi || appel_cote($pdo, $id, $moi) !== 'vers') json_out(['error' => 'Appel introuvable.'], 404);
        $st = $pdo->prepare("UPDATE appels SET statut='en_cours', reponse=?, repondu_le=NOW() WHERE id=? AND statut='sonne'");
        $st->execute([(string)($d['reponse'] ?? ''), $id]);
        json_out(['ok' => (bool)$st->rowCount()]);
    }

    case 'refuser': {
        $moi = appel_identite($pdo, $d);
        $id = (int)($d['id'] ?? 0);
        if (!$moi || appel_cote($pdo, $id, $moi) === null) json_out(['error' => 'Appel introuvable.'], 404);
        $pdo->prepare("UPDATE appels SET statut='refusee' WHERE id=? AND statut IN ('sonne','en_cours')")->execute([$id]);
        json_out(['ok' => true]);
    }

    case 'finir': {
        $moi = appel_identite($pdo, $d);
        $id = (int)($d['id'] ?? 0);
        if (!$moi || appel_cote($pdo, $id, $moi) === null) json_out(['error' => 'Appel introuvable.'], 404);
        $pdo->prepare("UPDATE appels SET statut='terminee', duree_sec=GREATEST(duree_sec,?) WHERE id=? AND statut IN ('sonne','en_cours')")
            ->execute([max(0, (int)($d['duree'] ?? 0)), $id]);
        json_out(['ok' => true]);
    }

    case 'candidat': {           // échange des candidats ICE
        $moi = appel_identite($pdo, $d);
        $id = (int)($d['id'] ?? 0);
        $cote = $moi ? appel_cote($pdo, $id, $moi) : null;
        if (!$cote) json_out(['ok' => false]);
        $pdo->prepare("INSERT INTO appels_candidats (appel_id,cote,donnee) VALUES (?,?,?)")
            ->execute([$id, $cote, (string)($d['donnee'] ?? '')]);
        json_out(['ok' => true]);
    }

    case 'journal': {            // liste pour l'admin
        if (!admin_me()) json_out(['error' => 'Accès réservé aux admins.'], 403);
        $rows = $pdo->query("SELECT a.id, a.commande_id, a.de_role, a.de_nom, a.vers_role, a.vers_user_id, a.canal, a.statut,
                                    a.duree_sec, a.pos_lat, a.pos_lng, a.cree_le, a.repondu_le, c.reference,
                                    vu.prenom AS vers_prenom, vu.nom AS vers_nom
                             FROM appels a
                             LEFT JOIN commandes c ON c.id=a.commande_id
                             LEFT JOIN utilisateurs vu ON vu.id=a.vers_user_id
                             ORDER BY a.id DESC LIMIT 150")->fetchAll();
        json_out(['appels' => $rows]);
    }

    case 'supprimer': {
        if (!admin_me()) json_out(['error' => 'Accès réservé aux admins.'], 403);
        check_csrf();
        $pdo->prepare("DELETE FROM appels WHERE id=?")->execute([(int)($d['id'] ?? 0)]);
        json_out(['ok' => true]);
    }

    default:
        json_out(['error' => 'Action inconnue.'], 404);
    }
} catch (Throwable $e) {
    json_out(['error' => 'Erreur serveur : ' . $e->getMessage()], 500);
}
