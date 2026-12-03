<?php
/**
 * Plugin Name: HEUTE Tutorials
 * Description: Records narrated video tutorials of HEUTE HQ (the management dashboard) and shows them to admins and staff on a "Help & tutorials" page inside HQ. Recordings use safe sample clients and never show real client data.
 * Version: 1.0.0
 * Author: YMLK Technologies
 * Author URI: https://ymlktechnologies.com
 * Requires at least: 6.2
 * Requires PHP: 7.4
 * Text Domain: heute-tutorials
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'HEUTE_TUT_VERSION', '1.0.0' );
define( 'HEUTE_TUT_FILE', __FILE__ );
require_once __DIR__ . '/includes/class-ht-updater.php';

final class HEUTE_Tutorials {

	const OPT      = 'heute_tut_settings';
	const SESSION  = 'heute_tut_session';
	const COOKIE   = 'heute_tut';
	const VID_META = '_heute_tutorial';
	const CAP      = 'manage_options';
	const PAGE     = 'heute-tutorials';
	const NS       = 'heute-tut/v1';
	const DOMAIN   = '@example.com';

	/**
	 * Tutorials. who: "all" = shown to staff and admins in HQ, "admin" = admins only.
	 * view: how HQ looks while recording ("staff" hides admin-only menus and figures).
	 */
	public static function tutorials() {
		return array(
			'login'       => array( 'who' => 'all', 'view' => 'staff', 'title' => 'How to sign in to HEUTE HQ', 'desc' => 'Open HEUTE HQ, sign in, stay signed in, and what to do if you forget your password.' ),
			'two_step'    => array( 'who' => 'all', 'view' => 'staff', 'title' => 'How to turn on two-step sign-in', 'desc' => 'Protect your account with a code from your phone, and keep your recovery codes safe.' ),
			'overview'    => array( 'who' => 'all', 'view' => 'staff', 'title' => 'Your Overview: the day at a glance', 'desc' => 'Today’s sessions, new clients, open cases, documents to review and unread messages.' ),
			'bookings'    => array( 'who' => 'all', 'view' => 'staff', 'title' => 'How to manage bookings', 'desc' => 'Find a booking, add the video call link, update the status and email the client.' ),
			'clients'     => array( 'who' => 'all', 'view' => 'staff', 'title' => 'How to find and update a client', 'desc' => 'Search clients, move them through the stages, assign them and keep notes.' ),
			'add_client'  => array( 'who' => 'all', 'view' => 'staff', 'title' => 'How to add a new client', 'desc' => 'Add someone who called, walked in or wrote on WhatsApp.' ),
			'documents'   => array( 'who' => 'all', 'view' => 'staff', 'title' => 'How to request and check documents', 'desc' => 'Ask a client for documents, email the checklist, then approve or ask for a new upload.' ),
			'messages'    => array( 'who' => 'all', 'view' => 'staff', 'title' => 'How to message clients', 'desc' => 'Reply to clients, new-message alerts and the chime, and the Messages inbox.' ),
			'help'        => array( 'who' => 'all', 'view' => 'staff', 'title' => 'Where to find help', 'desc' => 'These videos, signing out safely, and who to contact.' ),
			'admin_tour'  => array( 'who' => 'admin', 'view' => 'admin', 'title' => 'Admin tour: revenue and admin menus', 'desc' => 'What admins see that staff don’t: revenue, fees and the admin menus.' ),
			'consultations' => array( 'who' => 'admin', 'view' => 'admin', 'title' => 'How to set up consultations and fees', 'desc' => 'Add or change what clients can book, how long it takes and what it costs.' ),
			'team'        => array( 'who' => 'admin', 'view' => 'admin', 'title' => 'How to add and manage your team', 'desc' => 'Invite staff, choose Admin or Staff, reset two-step sign-in and remove access.' ),
			'settings'    => array( 'who' => 'admin', 'view' => 'admin', 'title' => 'How to change opening hours and booking rules', 'desc' => 'Offices and online hours, closed dates, reminders, documents and security.' ),
			'website'     => array( 'who' => 'admin', 'view' => 'admin', 'title' => 'How to update the website', 'desc' => 'Edit destinations, services, packages, FAQs, team and more, without WordPress.' ),
		);
	}

	public static function init() {
		add_action( 'admin_menu', array( __CLASS__, 'menu' ), 99 );
		add_action( 'admin_init', array( __CLASS__, 'save_settings' ) );
		add_action( 'admin_enqueue_scripts', array( __CLASS__, 'assets' ) );
		add_action( 'rest_api_init', array( __CLASS__, 'routes' ) );
		add_action( 'admin_post_heute_tut_preview', array( __CLASS__, 'preview' ) );

		// Sample clients use @example.com addresses: never send them email.
		add_filter( 'pre_wp_mail', array( __CLASS__, 'block_sample_mail' ), 5, 2 );

		// While a recording runs (only in the recording browser): staff view, and sample data only.
		add_filter( 'user_has_cap', array( __CLASS__, 'staff_view_caps' ), 99, 4 );
		add_filter( 'rest_post_dispatch', array( __CLASS__, 'sample_only' ), 20, 3 );

		// The Help & tutorials page inside HEUTE HQ.
		add_action( 'hc_hq_scripts', array( __CLASS__, 'hq_script' ) );

		HT_GH_Updater::init( __FILE__, HEUTE_TUT_VERSION );
	}

	/* ------------------------------------------------------------------ */
	/* Settings                                                            */
	/* ------------------------------------------------------------------ */

	public static function settings() {
		$s = get_option( self::OPT, array() );
		$s = is_array( $s ) ? $s : array();
		if ( empty( $s['api_key'] ) && empty( $s['cleared'] ) ) {
			// Reuse a key saved by the YMLK tutorial recorders on this site, if any.
			foreach ( array( 'ymlk_smt_settings', 'ymlk_tr_settings' ) as $o ) {
				$old = get_option( $o );
				if ( is_array( $old ) && ! empty( $old['api_key'] ) ) {
					$s['api_key'] = $old['api_key'];
					break;
				}
			}
		}
		return wp_parse_args( $s, array( 'api_key' => '', 'voice' => 'coral', 'model' => 'gpt-4o-mini-tts' ) );
	}

	public static function voices() {
		return array( 'coral', 'nova', 'shimmer', 'sage', 'alloy', 'ash', 'ballad', 'echo', 'fable', 'onyx', 'verse' );
	}

	public static function save_settings() {
		if ( empty( $_POST['heute_tut_save'] ) || ! current_user_can( self::CAP ) ) {
			return;
		}
		check_admin_referer( 'heute_tut_settings' );
		$s     = self::settings();
		$key   = isset( $_POST['heute_tut_api_key'] ) ? trim( sanitize_text_field( wp_unslash( $_POST['heute_tut_api_key'] ) ) ) : '';
		$voice = isset( $_POST['heute_tut_voice'] ) ? sanitize_key( wp_unslash( $_POST['heute_tut_voice'] ) ) : 'coral';
		if ( '' !== $key && false === strpos( $key, '•' ) ) {
			$s['api_key'] = $key;
			$s['cleared'] = false;
		}
		if ( ! empty( $_POST['heute_tut_clear_key'] ) ) {
			$s['api_key'] = '';
			$s['cleared'] = true;
		}
		$s['voice'] = in_array( $voice, self::voices(), true ) ? $voice : 'coral';
		update_option( self::OPT, $s, false );
		add_settings_error( 'heute_tut', 'saved', 'Settings saved.', 'updated' );
	}

	/* ------------------------------------------------------------------ */
	/* Recorder page (wp-admin, site owner only)                           */
	/* ------------------------------------------------------------------ */

	public static function menu() {
		global $menu;
		$parent = 'tools.php';
		foreach ( (array) $menu as $m ) {
			if ( isset( $m[2] ) && 'hc-hq' === $m[2] ) {
				$parent = 'hc-hq';
			}
		}
		add_submenu_page( $parent, 'Tutorial Recorder', 'Tutorial Recorder', self::CAP, self::PAGE, array( __CLASS__, 'page' ) );
	}

	public static function assets( $hook ) {
		if ( false === strpos( (string) $hook, self::PAGE ) ) {
			return;
		}
		$base = plugin_dir_url( __FILE__ );
		$dir  = plugin_dir_path( __FILE__ );
		wp_enqueue_style( 'heute-tut', $base . 'assets/admin.css', array(), HEUTE_TUT_VERSION . '.' . filemtime( $dir . 'assets/admin.css' ) );
		wp_enqueue_script( 'heute-tut', $base . 'assets/recorder.js', array(), HEUTE_TUT_VERSION . '.' . filemtime( $dir . 'assets/recorder.js' ), true );
		$s = self::settings();
		wp_localize_script(
			'heute-tut',
			'HEUTETUT',
			array(
				'rest'      => esc_url_raw( rest_url( self::NS . '/' ) ),
				'nonce'     => wp_create_nonce( 'wp_rest' ),
				'hasVoice'  => '' !== $s['api_key'],
				'cookie'    => self::COOKIE,
				'tutorials' => self::tutorials(),
			)
		);
	}

	public static function page() {
		if ( ! current_user_can( self::CAP ) ) {
			return;
		}
		$s      = self::settings();
		$masked = $s['api_key'] ? substr( $s['api_key'], 0, 3 ) . str_repeat( '•', 12 ) . substr( $s['api_key'], -4 ) : '';
		$videos = self::videos( true );
		$have   = array();
		foreach ( $videos as $v ) {
			$have[ $v['key'] ] = true;
		}
		?>
		<div class="wrap ymlk-tr">
			<h1>HEUTE HQ Tutorial Recorder</h1>
			<?php settings_errors( 'heute_tut' ); ?>
			<?php if ( ! class_exists( 'HC_HQ' ) ) : ?>
				<div class="notice notice-error"><p><strong>HEUTE Core is not active.</strong> These tutorials show HEUTE HQ, so HEUTE Core must be active.</p></div>
			<?php endif; ?>
			<p class="ymlk-tr-intro">Pick a tutorial and click <strong>Start Recording</strong>. The recorder walks through the real HEUTE HQ, narrates each step and saves an MP4. Finished videos appear for the team under <strong>Help &amp; tutorials</strong> in HEUTE HQ: “Everyone” videos for admins and staff, “Admins” videos for admins only.</p>
			<p class="ymlk-tr-tip">While recording, HQ shows <strong>only sample clients</strong> (Ama Owusu, Kwabena Mensah and others, all with @example.com addresses), never your real clients. They are created for the recording, never emailed, and deleted afterwards. Use Chrome or Edge on a computer; when asked, choose <strong>This tab</strong> and keep <strong>Also share tab audio</strong> on. Press <kbd>Esc</kbd> to cancel.</p>

			<?php foreach ( array( 'all' => 'For everyone (admins and staff)', 'admin' => 'For admins only' ) as $who => $label ) : ?>
				<h2 class="ymlk-tr-h"><?php echo esc_html( $label ); ?></h2>
				<div class="ymlk-tr-grid">
					<?php foreach ( self::tutorials() as $key => $t ) : ?>
						<?php
						if ( $t['who'] !== $who ) {
							continue;
						}
						?>
						<div class="ymlk-tr-card" data-key="<?php echo esc_attr( $key ); ?>">
							<h2><?php echo esc_html( $t['title'] ); ?><?php echo isset( $have[ $key ] ) ? ' <span class="ht-done" title="Recorded">✓</span>' : ''; ?></h2>
							<p><?php echo esc_html( $t['desc'] ); ?></p>
							<button type="button" class="button button-primary ymlk-tr-start" data-key="<?php echo esc_attr( $key ); ?>">Start Recording</button>
						</div>
					<?php endforeach; ?>
				</div>
			<?php endforeach; ?>

			<h2 class="ymlk-tr-h">Recorded videos</h2>
			<p class="description">If you record a tutorial again, HEUTE HQ shows the newest one. Delete older copies you no longer need.</p>
			<div class="ymlk-tr-videos">
				<?php if ( ! $videos ) : ?>
					<p class="description">No videos yet.</p>
				<?php endif; ?>
				<?php foreach ( $videos as $v ) : ?>
					<div class="ymlk-tr-video" data-id="<?php echo (int) $v['id']; ?>">
						<video src="<?php echo esc_url( $v['url'] ); ?>" controls preload="metadata"></video>
						<div class="ymlk-tr-video-meta">
							<strong><?php echo esc_html( $v['title'] ); ?></strong>
							<span><?php echo esc_html( ( 'admin' === $v['who'] ? 'Admins only' : 'Everyone' ) . ' · ' . $v['date'] . ' · ' . $v['size'] ); ?></span>
							<div class="ymlk-tr-video-actions">
								<a class="button" href="<?php echo esc_url( $v['url'] ); ?>" download>Download</a>
								<button type="button" class="button-link ymlk-tr-del" data-id="<?php echo (int) $v['id']; ?>">Delete</button>
							</div>
						</div>
					</div>
				<?php endforeach; ?>
			</div>

			<h2 class="ymlk-tr-h">Voice settings</h2>
			<form method="post" class="ymlk-tr-settings">
				<?php wp_nonce_field( 'heute_tut_settings' ); ?>
				<table class="form-table" role="presentation">
					<tr>
						<th scope="row"><label for="heute_tut_api_key">OpenAI API key</label></th>
						<td>
							<input type="password" id="heute_tut_api_key" name="heute_tut_api_key" class="regular-text" value="<?php echo esc_attr( $masked ); ?>" autocomplete="off" placeholder="sk-...">
							<?php if ( $s['api_key'] ) : ?>
								<label><input type="checkbox" name="heute_tut_clear_key" value="1"> Remove key</label>
							<?php endif; ?>
							<p class="description">Used only to turn the narration into speech. Without a key, videos have captions but no voice.</p>
						</td>
					</tr>
					<tr>
						<th scope="row"><label for="heute_tut_voice">Voice</label></th>
						<td>
							<select id="heute_tut_voice" name="heute_tut_voice">
								<?php foreach ( self::voices() as $voice ) : ?>
									<option value="<?php echo esc_attr( $voice ); ?>" <?php selected( $s['voice'], $voice ); ?>><?php echo esc_html( ucfirst( $voice ) ); ?></option>
								<?php endforeach; ?>
							</select>
						</td>
					</tr>
				</table>
				<p><button type="submit" name="heute_tut_save" value="1" class="button">Save settings</button></p>
			</form>
		</div>
		<?php
	}

	/** Recorded videos, newest first. $all = include every copy (recorder page); otherwise newest per tutorial. */
	public static function videos( $all = false ) {
		$q    = get_posts(
			array(
				'post_type'      => 'attachment',
				'post_status'    => 'inherit',
				'posts_per_page' => 100,
				'meta_key'       => self::VID_META, // phpcs:ignore
				'orderby'        => 'date',
				'order'          => 'DESC',
			)
		);
		$t    = self::tutorials();
		$out  = array();
		$seen = array();
		foreach ( $q as $p ) {
			$key = (string) get_post_meta( $p->ID, self::VID_META, true );
			if ( ! isset( $t[ $key ] ) || ( ! $all && isset( $seen[ $key ] ) ) ) {
				continue;
			}
			$seen[ $key ] = true;
			$file         = get_attached_file( $p->ID );
			$out[]        = array(
				'id'    => $p->ID,
				'key'   => $key,
				'who'   => $t[ $key ]['who'],
				'title' => $t[ $key ]['title'],
				'desc'  => $t[ $key ]['desc'],
				'url'   => wp_get_attachment_url( $p->ID ),
				'date'  => get_the_date( 'j M Y, H:i', $p ),
				'size'  => $file && file_exists( $file ) ? size_format( filesize( $file ), 1 ) : '',
			);
		}
		if ( ! $all ) {
			$order = array_flip( array_keys( $t ) );
			usort( $out, function ( $a, $b ) use ( $order ) {
				return $order[ $a['key'] ] - $order[ $b['key'] ];
			} );
		}
		return $out;
	}

	/* ------------------------------------------------------------------ */
	/* Help & tutorials page inside HEUTE HQ                               */
	/* ------------------------------------------------------------------ */

	public static function hq_script() {
		$cfg = array( 'rest' => esc_url_raw( rest_url( self::NS . '/' ) ) );
		echo '<script>window.HEUTE_TUT=' . wp_json_encode( $cfg ) . ';</script>' . "\n";
		echo '<script src="' . esc_url( plugin_dir_url( __FILE__ ) . 'assets/hq-tutorials.js?v=' . HEUTE_TUT_VERSION ) . '"></script>' . "\n"; // phpcs:ignore
	}

	public static function can_watch() {
		return is_user_logged_in() && class_exists( 'HC_Roles' ) && HC_Roles::can_access();
	}

	public static function rest_videos() {
		$manage = class_exists( 'HC_Roles' ) && HC_Roles::can_manage();
		$items  = array();
		foreach ( self::videos() as $v ) {
			if ( 'admin' === $v['who'] && ! $manage ) {
				continue;
			}
			$items[] = array( 'key' => $v['key'], 'who' => $v['who'], 'title' => $v['title'], 'desc' => $v['desc'], 'url' => $v['url'], 'date' => $v['date'] );
		}
		return rest_ensure_response(
			array(
				'items'   => $items,
				'manage'  => $manage,
				'contact' => array( 'name' => 'YMLK Technologies', 'url' => 'https://ymlktechnologies.com' ),
			)
		);
	}

	/* ------------------------------------------------------------------ */
	/* REST API                                                            */
	/* ------------------------------------------------------------------ */

	public static function routes() {
		$perm = function () {
			return current_user_can( self::CAP );
		};
		foreach ( array(
			'prepare'       => 'rest_prepare',
			'tts'           => 'rest_tts',
			'upload/chunk'  => 'rest_upload_chunk',
			'upload/finish' => 'rest_upload_finish',
			'cleanup'       => 'rest_cleanup',
			'act'           => 'rest_act',
		) as $path => $cb ) {
			register_rest_route( self::NS, '/' . $path, array( 'methods' => 'POST', 'callback' => array( __CLASS__, $cb ), 'permission_callback' => $perm ) );
		}
		register_rest_route( self::NS, '/video/(?P<id>\d+)', array( 'methods' => 'DELETE', 'callback' => array( __CLASS__, 'rest_delete_video' ), 'permission_callback' => $perm ) );
		register_rest_route( self::NS, '/videos', array( 'methods' => 'GET', 'callback' => array( __CLASS__, 'rest_videos' ), 'permission_callback' => array( __CLASS__, 'can_watch' ) ) );
	}

	/** Creates the sample clients and returns what the tutorial needs. */
	public static function rest_prepare( WP_REST_Request $r ) {
		$key = sanitize_key( $r->get_param( 'tutorial' ) );
		$t   = self::tutorials();
		if ( ! isset( $t[ $key ] ) ) {
			return new WP_Error( 'heute_tut_bad', 'Unknown tutorial.', array( 'status' => 400 ) );
		}
		if ( ! class_exists( 'HC_HQ' ) || ! class_exists( 'HC_Clients' ) || ! class_exists( 'HC_Vault' ) ) {
			return new WP_Error( 'heute_tut_core', 'HEUTE Core is not active on this site.', array( 'status' => 400 ) );
		}
		self::cleanup();
		global $wpdb;
		$token   = wp_generate_password( 24, false, false );
		$session = array(
			'token'   => $token,
			'user'    => get_current_user_id(),
			'view'    => $t[ $key ]['view'],
			'started' => time(),
			'maxId'   => (int) $wpdb->get_var( 'SELECT MAX(id) FROM ' . HC_Clients::table() ),
			'clients' => array(),
		);
		set_transient( self::SESSION, $session, HOUR_IN_SECONDS );
		$session = self::create_samples( $session );
		set_transient( self::SESSION, $session, HOUR_IN_SECONDS );

		$me  = wp_get_current_user();
		$hq  = HC_HQ::url();
		$pre = admin_url( 'admin-post.php?action=heute_tut_preview&page=' );
		return rest_ensure_response(
			array(
				'tutorial'  => $key,
				'token'     => $token,
				'view'      => $session['view'],
				'hq'        => $hq,
				'hqSpoken'  => self::spoken( $hq ),
				'site'      => home_url( '/' ),
				'portal'    => class_exists( 'HC_Portal' ) ? HC_Portal::url() : '',
				'preview'   => array(
					'login'    => $pre . 'login',
					'forgot'   => $pre . 'forgot',
					'code'     => $pre . 'code',
					'security' => $pre . 'security',
				),
				'forgotUrl' => add_query_arg( 'hq', 'forgot', $hq ),
				'realName'  => $me->display_name,
				'realEmail' => $me->user_email,
				'persona'   => 'admin' === $session['view'] ? 'Nana Adjei' : 'Akua Sarpong',
				'personaEmail' => 'admin' === $session['view'] ? 'nana@heuteconsultancy.com' : 'akua@heuteconsultancy.com',
				'role'      => 'admin' === $session['view'] ? 'Admin' : 'Staff',
				'samples'   => $session['ids'],
				'newClient' => array( 'name' => 'Yaw Darko', 'email' => 'yaw.darko' . self::DOMAIN, 'phone' => '+233 24 555 0142', 'country' => 'Ghana', 'service' => 'Study Abroad', 'destination' => 'Germany' ),
			)
		);
	}

	public static function rest_cleanup() {
		$n = self::cleanup();
		return rest_ensure_response( array( 'removed' => $n ) );
	}

	/** Small actions during a recording, e.g. a sample client sends a new message (to show the live alert). */
	public static function rest_act( WP_REST_Request $r ) {
		$s = self::session();
		if ( ! $s ) {
			return new WP_Error( 'heute_tut_session', 'No recording is running.', array( 'status' => 400 ) );
		}
		if ( 'client_message' === $r->get_param( 'do' ) ) {
			$cid = (int) ( $s['ids'][ sanitize_key( (string) $r->get_param( 'client' ) ) ] ?? 0 );
			if ( ! $cid ) {
				return new WP_Error( 'heute_tut_bad', 'Unknown sample client.', array( 'status' => 400 ) );
			}
			self::insert_message( $cid, sanitize_textarea_field( (string) $r->get_param( 'text' ) ), true, 0 );
			return rest_ensure_response( array( 'ok' => true ) );
		}
		return new WP_Error( 'heute_tut_bad', 'Unknown action.', array( 'status' => 400 ) );
	}

	/** Text-to-speech for one narration line, cached on disk so it is generated only once. */
	public static function rest_tts( WP_REST_Request $r ) {
		$s    = self::settings();
		$text = trim( wp_strip_all_tags( (string) $r->get_param( 'text' ) ) );
		if ( '' === $s['api_key'] ) {
			return new WP_Error( 'heute_tut_nokey', 'No OpenAI API key saved.', array( 'status' => 400 ) );
		}
		if ( '' === $text || strlen( $text ) > 1500 ) {
			return new WP_Error( 'heute_tut_text', 'Narration text is empty or too long.', array( 'status' => 400 ) );
		}
		$instructions = 'Speak like a warm, patient trainer showing a new team member how to use their company’s client management system. Calm, clear, friendly and professional. Moderate pace.';
		$up           = wp_upload_dir();
		$dir          = trailingslashit( $up['basedir'] ) . 'heute-tut/tts/';
		$hash         = md5( $s['model'] . '|' . $s['voice'] . '|' . $instructions . '|' . $text );
		$file         = $dir . $hash . '.mp3';
		$url          = trailingslashit( $up['baseurl'] ) . 'heute-tut/tts/' . $hash . '.mp3';
		if ( file_exists( $file ) && filesize( $file ) > 1000 ) {
			return rest_ensure_response( array( 'url' => $url ) );
		}
		wp_mkdir_p( $dir );
		$res = wp_remote_post(
			'https://api.openai.com/v1/audio/speech',
			array(
				'timeout' => 30,
				'headers' => array(
					'Authorization' => 'Bearer ' . $s['api_key'],
					'Content-Type'  => 'application/json',
				),
				'body'    => wp_json_encode(
					array(
						'model'           => $s['model'],
						'voice'           => $s['voice'],
						'input'           => $text,
						'instructions'    => $instructions,
						'response_format' => 'mp3',
					)
				),
			)
		);
		if ( is_wp_error( $res ) ) {
			return new WP_Error( 'heute_tut_tts', 'Voice service error: ' . $res->get_error_message(), array( 'status' => 502 ) );
		}
		$code = (int) wp_remote_retrieve_response_code( $res );
		if ( 200 !== $code ) {
			$body = json_decode( wp_remote_retrieve_body( $res ), true );
			$msg  = isset( $body['error']['message'] ) ? $body['error']['message'] : 'HTTP ' . $code;
			return new WP_Error( 'heute_tut_tts', 'Voice service error: ' . $msg, array( 'status' => 502 ) );
		}
		file_put_contents( $file, wp_remote_retrieve_body( $res ) ); // phpcs:ignore
		return rest_ensure_response( array( 'url' => $url ) );
	}

	/* ------------------------------------------------ Uploading in pieces */

	private static function chunk_dir() {
		$up  = wp_upload_dir();
		$dir = trailingslashit( $up['basedir'] ) . 'heute-tut-chunks';
		if ( ! is_dir( $dir ) ) {
			wp_mkdir_p( $dir );
			file_put_contents( $dir . '/index.php', "<?php // Silence is golden." ); // phpcs:ignore
			file_put_contents( $dir . '/.htaccess', "Require all denied\nDeny from all\n" ); // phpcs:ignore
		}
		foreach ( (array) glob( $dir . '/*.part*' ) as $old ) {
			if ( is_file( $old ) && filemtime( $old ) < time() - DAY_IN_SECONDS ) {
				@unlink( $old ); // phpcs:ignore
			}
		}
		return $dir;
	}

	private static function upload_id( $raw ) {
		$id = strtolower( (string) $raw );
		return preg_match( '/^[a-z0-9]{8,40}$/', $id ) ? $id : '';
	}

	public static function rest_upload_chunk( WP_REST_Request $r ) {
		$id    = self::upload_id( $r->get_param( 'uploadId' ) );
		$index = (int) $r->get_param( 'index' );
		if ( ! $id || $index < 0 || $index > 999 || empty( $_FILES['chunk']['tmp_name'] ) || ! is_uploaded_file( $_FILES['chunk']['tmp_name'] ) ) {
			return new WP_Error( 'heute_tut_bad', 'Missing piece of the video.', array( 'status' => 400 ) );
		}
		if ( (int) $_FILES['chunk']['size'] > 20 * MB_IN_BYTES ) {
			return new WP_Error( 'heute_tut_bad', 'Piece too large.', array( 'status' => 400 ) );
		}
		if ( ! move_uploaded_file( $_FILES['chunk']['tmp_name'], self::chunk_dir() . '/' . $id . '.part' . $index ) ) { // phpcs:ignore
			return new WP_Error( 'heute_tut_disk', 'The server could not store this piece of the video.', array( 'status' => 500 ) );
		}
		return rest_ensure_response( array( 'ok' => true, 'index' => $index ) );
	}

	public static function rest_upload_finish( WP_REST_Request $r ) {
		$id    = self::upload_id( $r->get_param( 'uploadId' ) );
		$total = (int) $r->get_param( 'total' );
		$key   = sanitize_key( $r->get_param( 'tutorial' ) );
		$t     = self::tutorials();
		if ( ! $id || $total < 1 || $total > 1000 || ! isset( $t[ $key ] ) ) {
			return new WP_Error( 'heute_tut_bad', 'Upload details are missing.', array( 'status' => 400 ) );
		}
		$dir = self::chunk_dir();
		for ( $i = 0; $i < $total; $i++ ) {
			if ( ! is_file( $dir . '/' . $id . '.part' . $i ) ) {
				return new WP_Error( 'heute_tut_missing', 'Part ' . ( $i + 1 ) . ' of the video did not arrive.', array( 'status' => 400, 'missing' => $i ) );
			}
		}
		$ext = 'webm' === $r->get_param( 'ext' ) ? 'webm' : 'mp4';
		$tmp = wp_tempnam( 'heute-tutorial.' . $ext );
		$out = fopen( $tmp, 'wb' ); // phpcs:ignore
		for ( $i = 0; $i < $total; $i++ ) {
			$part = $dir . '/' . $id . '.part' . $i;
			$in   = fopen( $part, 'rb' ); // phpcs:ignore
			stream_copy_to_stream( $in, $out );
			fclose( $in ); // phpcs:ignore
			@unlink( $part ); // phpcs:ignore
		}
		fclose( $out ); // phpcs:ignore

		require_once ABSPATH . 'wp-admin/includes/file.php';
		require_once ABSPATH . 'wp-admin/includes/media.php';
		require_once ABSPATH . 'wp-admin/includes/image.php';
		$allow = function ( $m ) {
			$m['mp4|m4v'] = 'video/mp4';
			$m['webm']    = 'video/webm';
			return $m;
		};
		add_filter( 'upload_mimes', $allow );
		$file = array(
			'name'     => sanitize_file_name( 'heute-tutorial-' . str_replace( '_', '-', $key ) . '-' . gmdate( 'Ymd-His' ) . '.' . $ext ),
			'tmp_name' => $tmp,
			'type'     => 'mp4' === $ext ? 'video/mp4' : 'video/webm',
			'size'     => filesize( $tmp ),
			'error'    => 0,
		);
		$aid  = media_handle_sideload( $file, 0, $t[ $key ]['title'] );
		remove_filter( 'upload_mimes', $allow );
		if ( file_exists( $tmp ) ) {
			@unlink( $tmp ); // phpcs:ignore
		}
		if ( is_wp_error( $aid ) ) {
			return $aid;
		}
		update_post_meta( $aid, self::VID_META, $key );
		return rest_ensure_response( array( 'id' => $aid, 'url' => wp_get_attachment_url( $aid ), 'title' => get_the_title( $aid ) ) );
	}

	public static function rest_delete_video( WP_REST_Request $r ) {
		$id = (int) $r['id'];
		if ( ! get_post_meta( $id, self::VID_META, true ) ) {
			return new WP_Error( 'heute_tut_bad', 'Not a tutorial video.', array( 'status' => 400 ) );
		}
		wp_delete_attachment( $id, true );
		return rest_ensure_response( array( 'deleted' => $id ) );
	}

	/* ------------------------------------------------------------------ */
	/* Recording session                                                   */
	/* ------------------------------------------------------------------ */

	public static function session() {
		$s = get_transient( self::SESSION );
		return is_array( $s ) && ! empty( $s['token'] ) ? $s : null;
	}

	/** True only for requests from the browser that is recording (it carries the session cookie). */
	public static function recording( $user_id = null ) {
		$s = self::session();
		if ( ! $s || empty( $_COOKIE[ self::COOKIE ] ) ) {
			return false;
		}
		$uid = null === $user_id ? get_current_user_id() : (int) $user_id;
		return (int) $s['user'] === $uid && hash_equals( $s['token'], (string) $_COOKIE[ self::COOKIE ] );
	}

	/** Staff view: while recording a staff tutorial, the recording admin is treated as staff in HQ. */
	public static function staff_view_caps( $allcaps, $caps, $args, $user ) {
		if ( empty( $allcaps['heute_manage'] ) || ! ( $user instanceof WP_User ) || empty( $_COOKIE[ self::COOKIE ] ) ) {
			return $allcaps;
		}
		$s = self::session();
		if ( $s && 'staff' === $s['view'] && (int) $s['user'] === (int) $user->ID && hash_equals( $s['token'], (string) $_COOKIE[ self::COOKIE ] ) ) {
			$allcaps['heute_manage'] = false;
		}
		return $allcaps;
	}

	/** IDs of every sample client: the ones made for the recording plus any added during it (@example.com). */
	public static function sample_ids() {
		$s = self::session();
		if ( ! $s ) {
			return array();
		}
		global $wpdb;
		$extra = $wpdb->get_col( $wpdb->prepare( 'SELECT id FROM ' . HC_Clients::table() . ' WHERE id > %d AND email LIKE %s', (int) $s['maxId'], '%' . $wpdb->esc_like( self::DOMAIN ) ) );
		return array_values( array_unique( array_map( 'intval', array_merge( array_values( (array) $s['clients'] ), $extra ) ) ) );
	}

	/** While recording, HQ lists show only sample clients, never real ones. */
	public static function sample_only( $result, $server, $request ) {
		$route = (string) $request->get_route();
		if ( 0 !== strpos( $route, '/heute/v1/hq/' ) || 'GET' !== $request->get_method() || ! self::recording() || ! ( $result instanceof WP_REST_Response ) ) {
			return $result;
		}
		$path = substr( $route, strlen( '/heute/v1/hq/' ) );
		$data = $result->get_data();
		$ids  = self::sample_ids();
		$in   = function ( $id ) use ( $ids ) {
			return in_array( (int) $id, $ids, true );
		};
		switch ( $path ) {
			case 'overview':
				$data = self::sample_overview( $ids, $data );
				break;
			case 'bookings':
			case 'clients':
				$data['items'] = array_values( array_filter( (array) $data['items'], function ( $x ) use ( $in, $path ) {
					return $in( 'clients' === $path ? $x['id'] : $x['clientId'] );
				} ) );
				$data['total'] = count( $data['items'] );
				$data['pages'] = 1;
				break;
			case 'messages':
			case 'documents':
				$data['items'] = array_values( array_filter( (array) $data['items'], function ( $x ) use ( $in ) {
					return $in( $x['clientId'] );
				} ) );
				break;
			case 'badges':
				$data = self::sample_badges( $ids );
				break;
			case 'live':
				$data['items']  = array_values( array_filter( (array) $data['items'], function ( $x ) use ( $in ) {
					return $in( $x['clientId'] );
				} ) );
				$data['badges'] = self::sample_badges( $ids );
				break;
			case 'team':
				$me   = array_values( array_filter( (array) $data, function ( $u ) {
					return ! empty( $u['self'] );
				} ) );
				$data = array_merge(
					$me,
					array(
						array( 'id' => 900001, 'name' => 'Kwame Asante', 'email' => 'kwame' . self::DOMAIN, 'role' => 'Staff', 'owner' => false, 'self' => false, 'twofa' => true ),
						array( 'id' => 900002, 'name' => 'Esi Larbi', 'email' => 'esi' . self::DOMAIN, 'role' => 'Staff', 'owner' => false, 'self' => false, 'twofa' => false ),
					)
				);
				break;
		}
		$result->set_data( $data );
		return $result;
	}

	private static function in_list( $ids ) {
		return $ids ? implode( ',', array_map( 'intval', $ids ) ) : '0';
	}

	public static function sample_badges( $ids ) {
		global $wpdb;
		$in = self::in_list( $ids );
		return array(
			'documents' => (int) $wpdb->get_var( 'SELECT COUNT(*) FROM ' . HC_Vault::t( 'documents' ) . " WHERE status = 'pending' AND client_id IN ({$in})" ),
			'messages'  => (int) $wpdb->get_var( 'SELECT COUNT(*) FROM ' . HC_Vault::t( 'messages' ) . " WHERE from_client = 1 AND read_at IS NULL AND client_id IN ({$in})" ),
		);
	}

	/** The Overview figures, worked out from the sample clients only. */
	public static function sample_overview( $ids, $real ) {
		global $wpdb;
		$in     = self::in_list( $ids );
		$t      = HC_Install::table();
		$ct     = HC_Clients::table();
		$tz     = wp_timezone();
		$now    = time();
		$utc    = function ( $ts ) {
			return gmdate( 'Y-m-d H:i:s', $ts );
		};
		$today0 = ( new DateTimeImmutable( 'today', $tz ) )->getTimestamp();
		$month0 = ( new DateTimeImmutable( 'first day of this month 00:00', $tz ) )->getTimestamp();
		$active = "status IN ('confirmed','completed') AND client_id IN ({$in})";
		$out    = array(
			'today'       => (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$t} WHERE {$active} AND start_utc >= %s AND start_utc < %s", $utc( $today0 ), $utc( $today0 + DAY_IN_SECONDS ) ) ),
			'week'        => (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$t} WHERE status = 'confirmed' AND client_id IN ({$in}) AND start_utc >= %s AND start_utc < %s", $utc( $now ), $utc( $now + 7 * DAY_IN_SECONDS ) ) ),
			'newClients'  => (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$ct} WHERE id IN ({$in})" ),
			'openCases'   => (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$ct} WHERE id IN ({$in}) AND stage IN ('booked','consulted','in_progress','submitted')" ),
			'awaitingPay' => 0,
		);
		if ( isset( $real['revenueText'] ) ) {
			$rev                = (float) $wpdb->get_var( "SELECT COALESCE(SUM(amount),0) FROM {$t} WHERE {$active}" );
			$out['revenueMonth'] = $rev;
			$out['revenueText']  = html_entity_decode( wp_strip_all_tags( HC_Bookings::money( $rev ) ) );
			$months              = array();
			$demo                = array( 3, 5, 4, 7, 6, 0 );
			for ( $i = 5; $i >= 0; $i-- ) {
				$a        = new DateTimeImmutable( "first day of -{$i} month 00:00", $tz );
				$n        = 0 === $i ? (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$t} WHERE {$active}" ) : $demo[ 5 - $i ];
				$months[] = array( 'label' => $a->format( 'M' ), 'bookings' => $n, 'revenue' => $n * 350.0 );
			}
			$out['months'] = $months;
		}
		$stages = array();
		foreach ( $wpdb->get_results( "SELECT stage, COUNT(*) n FROM {$ct} WHERE id IN ({$in}) GROUP BY stage" ) as $r ) {
			$stages[ $r->stage ] = (int) $r->n;
		}
		$out['stages']   = $stages;
		$up              = $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$t} WHERE status = 'confirmed' AND client_id IN ({$in}) AND start_utc >= %s ORDER BY start_utc ASC LIMIT 8", $utc( $now - HOUR_IN_SECONDS ) ) );
		$out['upcoming'] = array_map( array( 'HC_HQ_API', 'booking_out' ), $up );
		$acts            = $wpdb->get_results( 'SELECT a.*, c.name AS client_name FROM ' . HC_Clients::activity_table() . " a LEFT JOIN {$ct} c ON c.id = a.client_id WHERE a.client_id IN ({$in}) ORDER BY a.created_at DESC, a.id DESC LIMIT 10" );
		$out['activity'] = array_map( function ( $a ) {
			$u = $a->user_id ? get_userdata( $a->user_id ) : null;
			return array(
				'clientId' => (int) $a->client_id,
				'client'   => $a->client_name,
				'type'     => $a->type,
				'message'  => wp_trim_words( $a->message, 22 ),
				'by'       => $u ? $u->display_name : 'System',
				'at'       => gmdate( 'c', strtotime( $a->created_at . ' UTC' ) ),
			);
		}, $acts );
		$b                  = self::sample_badges( $ids );
		$out['docsPending'] = $b['documents'];
		$out['unreadMsgs']  = $b['messages'];
		return $out;
	}

	/* ------------------------------------------------------------------ */
	/* Sample clients                                                      */
	/* ------------------------------------------------------------------ */

	private static function ago( $seconds ) {
		return gmdate( 'Y-m-d H:i:s', time() - (int) $seconds );
	}

	/** A booking start time: $days from today at $time in that location's time zone (as UTC). */
	private static function slot( $days, $time, $location ) {
		$loc = HC_Settings::location( $location );
		$tz  = new DateTimeZone( $loc['tz'] ?? 'Africa/Accra' );
		$d   = new DateTimeImmutable( 'today ' . $time, $tz );
		$d   = $d->modify( ( $days >= 0 ? '+' : '' ) . (int) $days . ' days' );
		return $d->setTimezone( new DateTimeZone( 'UTC' ) );
	}

	private static function insert_message( $client_id, $body, $from_client, $ago, $read = true, $user_id = null ) {
		global $wpdb;
		$wpdb->insert(
			HC_Vault::t( 'messages' ),
			array(
				'client_id'   => (int) $client_id,
				'user_id'     => $from_client ? 0 : ( null === $user_id ? get_current_user_id() : (int) $user_id ),
				'from_client' => $from_client ? 1 : 0,
				'body'        => $body,
				'read_at'     => $read ? self::ago( max( 0, $ago - 60 ) ) : null,
				'created_at'  => self::ago( $ago ),
			)
		);
		HC_Clients::update( $client_id, array() );
	}

	private static function log_at( $client_id, $type, $msg, $ago, $user_id = 0, $booking_id = 0 ) {
		global $wpdb;
		$wpdb->insert(
			HC_Clients::activity_table(),
			array(
				'client_id'  => (int) $client_id,
				'booking_id' => (int) $booking_id,
				'type'       => $type,
				'message'    => $msg,
				'user_id'    => (int) $user_id,
				'created_at' => self::ago( $ago ),
			)
		);
	}

	/** A plain image that looks like a scanned document, clearly marked SAMPLE. */
	private static function sample_file( $title, $client ) {
		$tmp = wp_tempnam( 'heute-sample.png' );
		if ( function_exists( 'imagecreatetruecolor' ) ) {
			$im = imagecreatetruecolor( 1000, 700 );
			imagefill( $im, 0, 0, imagecolorallocate( $im, 246, 243, 236 ) );
			$navy = imagecolorallocate( $im, 20, 43, 64 );
			$gold = imagecolorallocate( $im, 184, 154, 90 );
			$grey = imagecolorallocate( $im, 170, 170, 170 );
			imagefilledrectangle( $im, 0, 0, 1000, 90, $navy );
			imagestring( $im, 5, 40, 35, strtoupper( $title ), imagecolorallocate( $im, 255, 255, 255 ) );
			imagefilledrectangle( $im, 40, 140, 300, 470, $grey );
			foreach ( array( 'Name: ' . $client, 'Document: ' . $title, 'Number: X0000000', 'For tutorial use only' ) as $i => $line ) {
				imagestring( $im, 5, 340, 160 + $i * 50, $line, $navy );
			}
			imagestring( $im, 5, 340, 420, 'SAMPLE - NOT A REAL DOCUMENT', $gold );
			imagepng( $im, $tmp );
			imagedestroy( $im );
		} else {
			// 1x1 PNG if image functions are missing.
			file_put_contents( $tmp, base64_decode( 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==' ) ); // phpcs:ignore
		}
		return array(
			'name'     => sanitize_file_name( strtolower( str_replace( ' ', '-', $title ) ) . '-' . strtolower( strtok( $client, ' ' ) ) . '.png' ),
			'tmp_name' => $tmp,
			'size'     => filesize( $tmp ),
			'error'    => 0,
		);
	}

	private static function add_request( $client_id, $label, $note = '' ) {
		global $wpdb;
		$wpdb->insert( HC_Vault::t( 'doc_requests' ), array( 'client_id' => (int) $client_id, 'label' => $label, 'note' => $note, 'created_by' => get_current_user_id(), 'created_at' => self::ago( 4 * DAY_IN_SECONDS ) ) );
		return (int) $wpdb->insert_id;
	}

	private static function add_doc( $client_id, $request_id, $label, $client_name, $status, $by_staff = false ) {
		global $wpdb;
		$d = HC_Vault::add_document( $client_id, self::sample_file( $label, $client_name ), $label, $request_id, $by_staff );
		if ( is_wp_error( $d ) || ! $d ) {
			return;
		}
		$wpdb->update( HC_Vault::t( 'documents' ), array( 'status' => $status, 'created_at' => self::ago( 26 * HOUR_IN_SECONDS ) ), array( 'id' => (int) $d->id ) );
	}

	private static function first_type() {
		$p = get_posts( array( 'post_type' => 'heute_consult_type', 'post_status' => 'publish', 'posts_per_page' => 1, 'orderby' => 'menu_order', 'order' => 'ASC' ) );
		if ( ! $p ) {
			return array( 'id' => 0, 'name' => 'Study Abroad Consultation', 'duration' => 45, 'price' => 350 );
		}
		return array(
			'id'       => (int) $p[0]->ID,
			'name'     => $p[0]->post_title,
			'duration' => (int) ( get_post_meta( $p[0]->ID, '_hc_duration', true ) ?: 45 ),
			'price'    => (float) get_post_meta( $p[0]->ID, '_hc_price', true ),
		);
	}

	public static function create_samples( $session ) {
		$me    = get_current_user_id();
		$type  = self::first_type();
		$cur   = function_exists( 'get_woocommerce_currency' ) ? get_woocommerce_currency() : 'GHS';
		$price = $type['price'] > 0 ? $type['price'] : 350;
		$hour  = (int) wp_date( 'G' );
		$today = $hour < 15 ? '15:00' : ( $hour < 20 ? ( $hour + 2 ) . ':00' : '21:30' );

		$people = array(
			'ama'     => array( 'name' => 'Ama Owusu', 'email' => 'ama.owusu', 'phone' => '+233 24 555 0101', 'country' => 'Ghana', 'service' => 'Study Abroad', 'destination' => 'Germany', 'stage' => 'in_progress', 'source' => 'Online booking', 'assigned' => $me, 'age' => 9 * DAY_IN_SECONDS ),
			'kwabena' => array( 'name' => 'Kwabena Mensah', 'email' => 'kwabena.mensah', 'phone' => '+233 20 555 0177', 'country' => 'Ghana', 'service' => 'Visa Application', 'destination' => 'Canada', 'stage' => 'booked', 'source' => 'Online booking', 'assigned' => $me, 'age' => 3 * DAY_IN_SECONDS ),
			'lena'    => array( 'name' => 'Lena Schmidt', 'email' => 'lena.schmidt', 'phone' => '+49 151 5550 1234', 'country' => 'Germany', 'service' => 'Travel Planning', 'destination' => 'Ghana', 'stage' => 'booked', 'source' => 'Online booking', 'assigned' => 0, 'age' => 2 * DAY_IN_SECONDS ),
			'kofi'    => array( 'name' => 'Kofi Boateng', 'email' => 'kofi.boateng', 'phone' => '+233 26 555 0190', 'country' => 'Ghana', 'service' => 'Study Abroad', 'destination' => 'United Kingdom', 'stage' => 'submitted', 'source' => 'Online booking', 'assigned' => $me, 'age' => 30 * DAY_IN_SECONDS ),
			'efua'    => array( 'name' => 'Efua Addo', 'email' => 'efua.addo', 'phone' => '+233 27 555 0133', 'country' => 'Ghana', 'service' => 'Visa Application', 'destination' => 'United States', 'stage' => 'approved', 'source' => 'Contact form', 'assigned' => $me, 'age' => 45 * DAY_IN_SECONDS ),
			'yaa'     => array( 'name' => 'Yaa Asantewaa', 'email' => 'yaa.asantewaa', 'phone' => '+233 50 555 0168', 'country' => 'Ghana', 'service' => 'Study Abroad', 'destination' => 'Netherlands', 'stage' => 'new_lead', 'source' => 'Contact form', 'assigned' => 0, 'age' => 5 * HOUR_IN_SECONDS ),
		);
		global $wpdb;
		$ids = array();
		foreach ( $people as $k => $p ) {
			$wpdb->insert(
				HC_Clients::table(),
				array(
					'name'        => $p['name'],
					'email'       => $p['email'] . self::DOMAIN,
					'phone'       => $p['phone'],
					'country'     => $p['country'],
					'stage'       => $p['stage'],
					'service'     => $p['service'],
					'destination' => $p['destination'],
					'source'      => $p['source'],
					'assigned_to' => (int) $p['assigned'],
					'user_id'     => 0,
					'closed_at'   => 'approved' === $p['stage'] ? self::ago( 5 * DAY_IN_SECONDS ) : null,
					'created_at'  => self::ago( $p['age'] ),
					'updated_at'  => self::ago( min( $p['age'], 3 * HOUR_IN_SECONDS ) ),
				)
			);
			$ids[ $k ] = (int) $wpdb->insert_id;
		}
		$session['clients'] = array_values( $ids );
		$session['ids']     = $ids;
		set_transient( self::SESSION, $session, HOUR_IN_SECONDS );

		// Bookings.
		$book = function ( $k, $days, $time, $loc, $status, $notes = '' ) use ( $people, $ids, $type, $price, $cur ) {
			$p     = $people[ $k ];
			$start = self::slot( $days, $time, $loc );
			$b     = HC_Bookings::create(
				array(
					'type_id'        => $type['id'],
					'type_name'      => $type['name'],
					'location'       => $loc,
					'start_utc'      => $start->format( 'Y-m-d H:i:s' ),
					'end_utc'        => $start->modify( '+' . $type['duration'] . ' minutes' )->format( 'Y-m-d H:i:s' ),
					'duration'       => $type['duration'],
					'status'         => $status,
					'amount'         => $price,
					'currency'       => $cur,
					'client_id'      => $ids[ $k ],
					'client_name'    => $p['name'],
					'client_email'   => $p['email'] . self::DOMAIN,
					'client_phone'   => $p['phone'],
					'client_country' => $p['country'],
					'client_notes'   => $notes,
					'created_at'     => self::ago( max( HOUR_IN_SECONDS, $p['age'] - HOUR_IN_SECONDS ) ),
				)
			);
			if ( $b ) {
				self::log_at( $ids[ $k ], 'booking', 'Booked ' . $type['name'] . ' (' . ( HC_Settings::location( $loc )['short'] ?? $loc ) . ') for ' . HC_Bookings::local( $b ) . '. Ref ' . $b->ref . '.', max( HOUR_IN_SECONDS, $p['age'] - HOUR_IN_SECONDS ), 0, $b->id );
			}
			return $b;
		};
		$book( 'kwabena', 0, $today, 'kumasi', 'confirmed', 'I would like to ask about a visitor visa for Canada.' );
		$book( 'ama', 1, '10:00', 'online', 'confirmed', 'I have an admission offer from a university in Germany and need help with my student visa.' );
		$book( 'lena', 3, '11:00', 'hamburg', 'confirmed', 'Planning a two-week trip to Ghana in March.' );
		$book( 'kofi', -6, '14:00', 'online', 'completed' );
		$book( 'efua', -25, '09:30', 'kumasi', 'completed' );

		// Timeline notes and stage changes.
		self::log_at( $ids['ama'], 'stage', 'Stage changed from Consultation done to Application in progress.', 6 * DAY_IN_SECONDS, $me );
		self::log_at( $ids['ama'], 'note', 'Call with Ama: admission letter received. She needs a blocked account and health insurance before the visa appointment.', 5 * DAY_IN_SECONDS, $me );
		self::log_at( $ids['kofi'], 'stage', 'Stage changed from Application in progress to Application submitted.', 2 * DAY_IN_SECONDS, $me );
		self::log_at( $ids['efua'], 'stage', 'Stage changed from Application submitted to Approved.', 5 * DAY_IN_SECONDS, $me );
		self::log_at( $ids['yaa'], 'form', 'Sent an enquiry through the contact form: “I want to study nursing in the Netherlands. Can you help?”', 5 * HOUR_IN_SECONDS, 0 );

		// Documents.
		$r1 = self::add_request( $ids['ama'], 'Passport (bio page)' );
		self::add_request( $ids['ama'], 'Bank statement (last 6 months)', 'Stamped by the bank, all pages.' );
		$r3 = self::add_request( $ids['ama'], 'Admission letter' );
		self::add_doc( $ids['ama'], $r1, 'Passport (bio page)', 'Ama Owusu', 'pending' );
		self::add_doc( $ids['ama'], $r3, 'Admission letter', 'Ama Owusu', 'approved' );
		$r4 = self::add_request( $ids['kofi'], 'Passport (bio page)' );
		self::add_doc( $ids['kofi'], $r4, 'Passport (bio page)', 'Kofi Boateng', 'approved' );
		$r5 = self::add_request( $ids['kwabena'], 'Passport (bio page)' );
		self::add_doc( $ids['kwabena'], $r5, 'Passport (bio page)', 'Kwabena Mensah', 'pending' );

		// Messages.
		self::insert_message( $ids['ama'], 'Hello, I have uploaded my passport. Do you also need my bank statement?', true, 2 * DAY_IN_SECONDS );
		self::insert_message( $ids['ama'], 'Thank you, Ama. Yes, please upload a bank statement for the last 6 months, stamped by your bank.', false, DAY_IN_SECONDS + 3 * HOUR_IN_SECONDS, true, $me );
		self::insert_message( $ids['ama'], 'Okay, I will upload it this week. Thank you!', true, 2 * HOUR_IN_SECONDS, false );
		self::insert_message( $ids['kwabena'], 'Good morning. Can I bring my original documents to the Kumasi office for my appointment?', true, 40 * MINUTE_IN_SECONDS, false );
		self::insert_message( $ids['kofi'], 'Your application has been submitted. We will let you know as soon as we hear back.', false, 2 * DAY_IN_SECONDS, true, $me );

		// Activity "updated" times so the client list is in a natural order.
		foreach ( array( 'kwabena' => 40 * MINUTE_IN_SECONDS, 'ama' => 2 * HOUR_IN_SECONDS, 'yaa' => 5 * HOUR_IN_SECONDS, 'kofi' => 2 * DAY_IN_SECONDS, 'lena' => 2 * DAY_IN_SECONDS + HOUR_IN_SECONDS, 'efua' => 5 * DAY_IN_SECONDS ) as $k => $a ) {
			$wpdb->update( HC_Clients::table(), array( 'updated_at' => self::ago( $a ) ), array( 'id' => $ids[ $k ] ) );
		}
		return $session;
	}

	/** Deletes every sample client and everything attached to them. Never touches other clients. */
	public static function cleanup() {
		global $wpdb;
		$s   = self::session();
		$ids = $s ? self::sample_ids() : array();
		// Safety net: sample clients left behind by an interrupted recording.
		$left = $wpdb->get_col( $wpdb->prepare( 'SELECT id FROM ' . HC_Clients::table() . ' WHERE email IN (' . implode( ',', array_fill( 0, 7, '%s' ) ) . ')', 'ama.owusu' . self::DOMAIN, 'kwabena.mensah' . self::DOMAIN, 'lena.schmidt' . self::DOMAIN, 'kofi.boateng' . self::DOMAIN, 'efua.addo' . self::DOMAIN, 'yaa.asantewaa' . self::DOMAIN, 'yaw.darko' . self::DOMAIN ) );
		$ids  = array_values( array_unique( array_map( 'intval', array_merge( $ids, (array) $left ) ) ) );
		$n    = 0;
		foreach ( $ids as $id ) {
			$c = HC_Clients::get( $id );
			if ( ! $c || substr( (string) $c->email, -strlen( self::DOMAIN ) ) !== self::DOMAIN ) {
				continue; // only ever sample clients
			}
			if ( class_exists( 'HC_Care' ) ) {
				HC_Care::purge_client( $id );
			}
			$wpdb->delete( HC_Vault::t( 'doc_requests' ), array( 'client_id' => $id ) );
			$wpdb->delete( HC_Vault::t( 'messages' ), array( 'client_id' => $id ) );
			$wpdb->delete( HC_Clients::activity_table(), array( 'client_id' => $id ) );
			$wpdb->delete( HC_Install::table(), array( 'client_id' => $id ) );
			$wpdb->delete( HC_Clients::table(), array( 'id' => $id ) );
			$n++;
		}
		delete_transient( self::SESSION );
		return $n;
	}

	/** Sample addresses (@example.com) never receive email. */
	public static function block_sample_mail( $return, $atts ) {
		if ( null !== $return ) {
			return $return;
		}
		$to   = is_array( $atts['to'] ) ? $atts['to'] : explode( ',', (string) $atts['to'] );
		$keep = array_filter( array_map( 'trim', $to ), function ( $a ) {
			return '' !== $a && false === stripos( $a, self::DOMAIN );
		} );
		if ( count( $keep ) === count( array_filter( array_map( 'trim', $to ) ) ) ) {
			return $return;
		}
		if ( ! $keep ) {
			return true; // every recipient is a sample address: pretend it was sent
		}
		remove_filter( 'pre_wp_mail', array( __CLASS__, 'block_sample_mail' ), 5 );
		$ok = wp_mail( array_values( $keep ), $atts['subject'], $atts['message'], $atts['headers'], $atts['attachments'] );
		add_filter( 'pre_wp_mail', array( __CLASS__, 'block_sample_mail' ), 5, 2 );
		return $ok;
	}

	/* ------------------------------------------------------------------ */
	/* Sign-in screens for the login tutorials                             */
	/* ------------------------------------------------------------------ */

	/** How the HQ address sounds when read aloud. */
	public static function spoken( $url ) {
		$host = preg_replace( '/^www\./', '', (string) wp_parse_url( $url, PHP_URL_HOST ) );
		$path = trim( (string) wp_parse_url( $url, PHP_URL_PATH ), '/' );
		return str_replace( '.', ' dot ', $host ) . ' forward slash ' . str_replace( array( '/', '-' ), array( ' forward slash ', ' dash ' ), $path );
	}

	/**
	 * Shows the HQ sign-in screens as a signed-out person sees them. Forms are disarmed: they never sign
	 * anyone in, send emails or count as login attempts. The two-step screens use a made-up example key.
	 */
	public static function preview() {
		if ( ! current_user_can( self::CAP ) || ! class_exists( 'HC_HQ' ) ) {
			wp_die( 'Not allowed.' );
		}
		$page = isset( $_GET['page'] ) ? sanitize_key( wp_unslash( $_GET['page'] ) ) : 'login'; // phpcs:ignore
		$url  = 'forgot' === $page ? add_query_arg( 'hq', 'forgot', HC_HQ::url() ) : HC_HQ::url();
		$res  = wp_remote_get( add_query_arg( 'nc', wp_rand(), $url ), array( 'timeout' => 20, 'redirection' => 2 ) );
		$html = is_wp_error( $res ) ? '' : (string) wp_remote_retrieve_body( $res );
		if ( false === strpos( $html, 'hq-login-card' ) ) {
			wp_die( 'The HEUTE HQ sign-in page could not be loaded.' );
		}
		if ( 'code' === $page || 'security' === $page ) {
			$card = 'code' === $page ? self::mock_code() : self::mock_security();
			$html = preg_replace( '#<div class="hq-login-card">.*?</div>\s*<p class="hq-login-foot">#s', '<div class="hq-login-card">' . $card . '</div><p class="hq-login-foot">', $html, 1 );
			if ( 'security' === $page ) {
				$html = str_replace( 'class="hq-login"', 'class="hq-login hq-login-wide"', $html );
				$qr   = '<script src="' . esc_url( HC_URL . 'assets/qr.js?v=' . HC_VERSION ) . '"></script><script>(function(){var el=document.getElementById("hq-qr");if(el&&window.HCQRsvg){el.innerHTML=window.HCQRsvg(el.getAttribute("data-uri"),200);}})();</script>';
				$html = str_replace( '</body>', $qr . '</body>', $html );
			}
		}
		// Disarm every form.
		$html = preg_replace( '#<form([^>]*)action="[^"]*"#i', '<form$1action="#" onsubmit="return false"', $html );
		$html = preg_replace( '#<form(?![^>]*onsubmit)([^>]*)>#i', '<form$1 onsubmit="return false">', $html );
		nocache_headers();
		header( 'Content-Type: text/html; charset=utf-8' );
		echo $html; // phpcs:ignore -- the site's own sign-in page markup
		exit;
	}

	private static function mock_code() {
		return '<h1>Enter your code</h1><p class="hq-muted">Open your authenticator app and enter the 6-digit code for HEUTE HQ.</p>'
			. '<form method="post" action="#" autocomplete="off"><label class="hq-field"><span>6-digit code</span><input class="hq-code-input" type="text" name="code" inputmode="numeric" maxlength="11" placeholder="123456"></label>'
			. '<button class="hq-btn hq-btn-block" type="submit">Verify &amp; sign in</button></form>'
			. '<p class="hq-muted hq-small-note">Lost your phone? Enter one of your recovery codes instead (e.g. AB12C-3DE45), or ask an admin to reset two-step sign-in for you.</p>';
	}

	private static function mock_security() {
		$secret = 'HEUT EEXA MPLE SAMP LEKE YXYZ';
		$uri    = 'otpauth://totp/HEUTE%20HQ:example?secret=HEUTEEXAMPLESAMPLEKEYXYZ&issuer=HEUTE%20HQ';
		return '<h1>Two-step sign-in</h1><p class="hq-muted">Every time you sign in, you’ll also enter a code from an authenticator app on your phone. Someone who learns your password still can’t get in.</p>'
			. '<ol class="hq-steps"><li>Install <strong>Google Authenticator</strong>, <strong>Microsoft Authenticator</strong> or <strong>Authy</strong> on your phone.</li><li>In the app, tap <strong>+</strong> and scan this code:</li></ol>'
			. '<div class="hq-qr" id="hq-qr" data-uri="' . esc_attr( $uri ) . '"></div>'
			. '<p class="hq-muted hq-center">Can’t scan? Enter this key manually:<br><code class="hq-secret">' . esc_html( $secret ) . '</code></p>'
			. '<form method="post" action="#" autocomplete="off"><label class="hq-field"><span>3. Enter the 6-digit code the app shows</span><input class="hq-code-input" type="text" name="code" inputmode="numeric" maxlength="6" placeholder="123456"></label>'
			. '<button class="hq-btn hq-btn-block" type="submit">Turn on two-step sign-in</button></form>'
			. '<div class="ht-codes" style="display:none"><div class="hq-alert hq-alert-ok">Two-step sign-in is on. Save these recovery codes now – each works once if you lose your phone. They will not be shown again.</div>'
			. '<ol class="hq-recovery"><li><code>AB12C-3DE45</code></li><li><code>FG67H-8JK90</code></li><li><code>LM23N-4PQ56</code></li><li><code>RS78T-9UV01</code></li><li><code>WX34Y-5ZA67</code></li><li><code>BC89D-0EF12</code></li></ol>'
			. '<div class="hq-sec-actions"><button type="button" class="hq-btn hq-btn-ghost">Print codes</button><a class="hq-btn" href="#">I’ve saved them – continue</a></div></div>';
	}
}

HEUTE_Tutorials::init();
