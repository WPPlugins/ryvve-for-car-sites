<?php
/**
 * Plugin Name:       Ryvve for Car Sites
 * Plugin URI:        https://www.ryvve.app/tools/embed
 * Description:       Car calculators for shop, club and enthusiast sites: tire size comparison, wheel offset and fitment, gear ratio and regear, quarter mile and horsepower, compression ratio and displacement. Add them with a block or a shortcode.
 * Version:           1.0.0
 * Requires at least: 6.3
 * Requires PHP:      7.4
 * Author:            Ryvve
 * Author URI:        https://ryvve.app
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       ryvve-for-car-sites
 *
 * @package RyvveForCarSites
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'RYVVE_FCS_VERSION', '1.0.0' );
define( 'RYVVE_FCS_OPTION', 'ryvve_fcs_settings' );

/**
 * The calculators this plugin ships. Key = shortcode `type`.
 *
 * @return array<string, array{label: string, credit: string, url: string}>
 */
function ryvve_fcs_calculators() {
	return array(
		'tire-size'    => array(
			'label'  => __( 'Tire size comparison', 'ryvve-for-car-sites' ),
			'credit' => __( 'Tire size calculator by Ryvve', 'ryvve-for-car-sites' ),
			'url'    => 'https://www.ryvve.app/tools/tire-size-calculator',
		),
		'wheel-offset' => array(
			'label'  => __( 'Wheel offset and fitment', 'ryvve-for-car-sites' ),
			'credit' => __( 'Wheel offset calculator by Ryvve', 'ryvve-for-car-sites' ),
			'url'    => 'https://www.ryvve.app/tools/wheel-offset-calculator',
		),
		'gear-ratio'   => array(
			'label'  => __( 'Gear ratio and regear', 'ryvve-for-car-sites' ),
			'credit' => __( 'Gear ratio calculator by Ryvve', 'ryvve-for-car-sites' ),
			'url'    => 'https://www.ryvve.app/tools/gear-ratio-calculator',
		),
		'quarter-mile' => array(
			'label'  => __( 'Quarter mile, 0-60 and horsepower', 'ryvve-for-car-sites' ),
			'credit' => __( 'Quarter mile calculator by Ryvve', 'ryvve-for-car-sites' ),
			'url'    => 'https://www.ryvve.app/tools/0-60-calculator',
		),
		'engine'       => array(
			'label'  => __( 'Compression ratio and displacement', 'ryvve-for-car-sites' ),
			'credit' => __( 'Car calculators by Ryvve', 'ryvve-for-car-sites' ),
			'url'    => 'https://www.ryvve.app/tools',
		),
	);
}

/**
 * Saved settings merged over the defaults.
 *
 * The credit link is off until the site owner turns it on.
 *
 * @return array{theme: string, units: string, accent: string, credit: bool}
 */
function ryvve_fcs_settings() {
	$saved = get_option( RYVVE_FCS_OPTION, array() );
	if ( ! is_array( $saved ) ) {
		$saved = array();
	}
	return wp_parse_args(
		$saved,
		array(
			'theme'  => 'auto',
			'units'  => 'us',
			'accent' => '',
			'credit' => false,
		)
	);
}

/**
 * Register the bundled script. It is only enqueued on pages that show a
 * calculator. It makes no network requests and sets no cookies.
 */
function ryvve_fcs_register_assets() {
	wp_register_script(
		'ryvve-fcs-calculators',
		plugins_url( 'assets/calculators.js', __FILE__ ),
		array(),
		RYVVE_FCS_VERSION,
		array(
			'in_footer' => true,
			'strategy'  => 'defer',
		)
	);
}
add_action( 'init', 'ryvve_fcs_register_assets' );

/**
 * Build the calculator markup. Shared by the shortcode and the block.
 *
 * @param array<string, mixed> $atts Raw attributes.
 * @return string
 */
function ryvve_fcs_render( $atts ) {
	$settings    = ryvve_fcs_settings();
	$calculators = ryvve_fcs_calculators();

	$atts = shortcode_atts(
		array(
			'type'   => 'tire-size',
			'theme'  => '',
			'units'  => '',
			'accent' => '',
			'title'  => 'yes',
		),
		is_array( $atts ) ? $atts : array(),
		'ryvve_calculator'
	);

	$type = sanitize_key( $atts['type'] );
	if ( ! isset( $calculators[ $type ] ) ) {
		if ( current_user_can( 'edit_posts' ) ) {
			return '<p>' . sprintf(
				/* translators: %s: comma separated list of calculator types. */
				esc_html__( 'Ryvve calculator: unknown type. Use one of: %s', 'ryvve-for-car-sites' ),
				esc_html( implode( ', ', array_keys( $calculators ) ) )
			) . '</p>';
		}
		return '';
	}

	$theme = sanitize_key( '' !== $atts['theme'] ? $atts['theme'] : $settings['theme'] );
	if ( ! in_array( $theme, array( 'auto', 'light', 'dark' ), true ) ) {
		$theme = 'auto';
	}
	$units = sanitize_key( '' !== $atts['units'] ? $atts['units'] : $settings['units'] );
	if ( ! in_array( $units, array( 'us', 'metric' ), true ) ) {
		$units = 'us';
	}
	$accent = sanitize_hex_color( '' !== $atts['accent'] ? $atts['accent'] : $settings['accent'] );
	$title  = in_array( strtolower( (string) $atts['title'] ), array( 'no', 'off', 'false', '0' ), true ) ? 'off' : 'on';

	wp_enqueue_script( 'ryvve-fcs-calculators' );

	$html  = '<div class="ryvve-calculator"';
	$html .= ' data-ryvve-calc="' . esc_attr( $type ) . '"';
	$html .= ' data-theme="' . esc_attr( $theme ) . '"';
	$html .= ' data-units="' . esc_attr( $units ) . '"';
	$html .= ' data-title="' . esc_attr( $title ) . '"';
	$html .= ' data-via="wp-plugin"';
	if ( $accent ) {
		$html .= ' data-accent="' . esc_attr( $accent ) . '"';
	}
	$html .= '>';
	$html .= '<noscript>' . esc_html__( 'Turn on JavaScript to use this calculator.', 'ryvve-for-car-sites' ) . '</noscript>';
	if ( ! empty( $settings['credit'] ) ) {
		$html .= '<a href="' . esc_url( $calculators[ $type ]['url'] ) . '" target="_blank" rel="noopener">' . esc_html( $calculators[ $type ]['credit'] ) . '</a>';
	}
	$html .= '</div>';

	return $html;
}

/**
 * [ryvve_calculator type="tire-size"]
 *
 * @param array<string, string>|string $atts Shortcode attributes.
 * @return string
 */
function ryvve_fcs_shortcode( $atts ) {
	return ryvve_fcs_render( $atts );
}
add_shortcode( 'ryvve_calculator', 'ryvve_fcs_shortcode' );

/**
 * Register the block. Rendered on the server so it shares the shortcode path.
 */
function ryvve_fcs_register_block() {
	if ( ! function_exists( 'register_block_type' ) ) {
		return;
	}

	wp_register_script(
		'ryvve-fcs-block',
		plugins_url( 'assets/block.js', __FILE__ ),
		array( 'wp-blocks', 'wp-element', 'wp-components', 'wp-block-editor', 'wp-i18n' ),
		RYVVE_FCS_VERSION,
		true
	);

	$choices = array();
	foreach ( ryvve_fcs_calculators() as $key => $calc ) {
		$choices[] = array(
			'value' => $key,
			'label' => $calc['label'],
		);
	}
	wp_add_inline_script(
		'ryvve-fcs-block',
		'window.ryvveFcsCalculators = ' . wp_json_encode( $choices ) . ';',
		'before'
	);
	wp_set_script_translations( 'ryvve-fcs-block', 'ryvve-for-car-sites' );

	register_block_type(
		__DIR__,
		array(
			'render_callback' => 'ryvve_fcs_render_block',
		)
	);
}
add_action( 'init', 'ryvve_fcs_register_block' );

/**
 * Block render callback.
 *
 * @param array<string, mixed> $attributes Block attributes.
 * @return string
 */
function ryvve_fcs_render_block( $attributes ) {
	$html = ryvve_fcs_render(
		array(
			'type'   => isset( $attributes['type'] ) ? $attributes['type'] : 'tire-size',
			'theme'  => isset( $attributes['theme'] ) ? $attributes['theme'] : '',
			'units'  => isset( $attributes['units'] ) ? $attributes['units'] : '',
			'accent' => isset( $attributes['accent'] ) ? $attributes['accent'] : '',
			'title'  => ( isset( $attributes['showTitle'] ) && ! $attributes['showTitle'] ) ? 'no' : 'yes',
		)
	);
	if ( '' === $html ) {
		return '';
	}
	return '<div ' . get_block_wrapper_attributes() . '>' . $html . '</div>';
}

/**
 * Settings.
 */
function ryvve_fcs_register_settings() {
	register_setting(
		'ryvve_fcs',
		RYVVE_FCS_OPTION,
		array(
			'type'              => 'array',
			'sanitize_callback' => 'ryvve_fcs_sanitize_settings',
			'default'           => array(),
		)
	);
}
add_action( 'admin_init', 'ryvve_fcs_register_settings' );

/**
 * Clean the settings form input.
 *
 * @param mixed $input Raw form input.
 * @return array{theme: string, units: string, accent: string, credit: bool}
 */
function ryvve_fcs_sanitize_settings( $input ) {
	$input  = is_array( $input ) ? $input : array();
	$theme  = isset( $input['theme'] ) ? sanitize_key( $input['theme'] ) : 'auto';
	$units  = isset( $input['units'] ) ? sanitize_key( $input['units'] ) : 'us';
	$accent = isset( $input['accent'] ) ? sanitize_hex_color( trim( (string) $input['accent'] ) ) : '';

	return array(
		'theme'  => in_array( $theme, array( 'auto', 'light', 'dark' ), true ) ? $theme : 'auto',
		'units'  => in_array( $units, array( 'us', 'metric' ), true ) ? $units : 'us',
		'accent' => $accent ? $accent : '',
		'credit' => ! empty( $input['credit'] ),
	);
}

/**
 * Settings page under Settings.
 */
function ryvve_fcs_admin_menu() {
	add_options_page(
		__( 'Ryvve for Car Sites', 'ryvve-for-car-sites' ),
		__( 'Ryvve for Car Sites', 'ryvve-for-car-sites' ),
		'manage_options',
		'ryvve-for-car-sites',
		'ryvve_fcs_settings_page'
	);
}
add_action( 'admin_menu', 'ryvve_fcs_admin_menu' );

/**
 * Settings link on the Plugins screen.
 *
 * @param string[] $links Existing action links.
 * @return string[]
 */
function ryvve_fcs_action_links( $links ) {
	array_unshift(
		$links,
		'<a href="' . esc_url( admin_url( 'options-general.php?page=ryvve-for-car-sites' ) ) . '">' . esc_html__( 'Settings', 'ryvve-for-car-sites' ) . '</a>'
	);
	return $links;
}
add_filter( 'plugin_action_links_' . plugin_basename( __FILE__ ), 'ryvve_fcs_action_links' );

/**
 * Render the settings page.
 */
function ryvve_fcs_settings_page() {
	if ( ! current_user_can( 'manage_options' ) ) {
		return;
	}
	$s = ryvve_fcs_settings();
	?>
	<div class="wrap">
		<h1><?php esc_html_e( 'Ryvve for Car Sites', 'ryvve-for-car-sites' ); ?></h1>
		<p><?php esc_html_e( 'Add a calculator to any page with the "Ryvve Car Calculator" block, or paste a shortcode.', 'ryvve-for-car-sites' ); ?></p>

		<h2><?php esc_html_e( 'Shortcodes', 'ryvve-for-car-sites' ); ?></h2>
		<table class="widefat striped" style="max-width:760px">
			<tbody>
			<?php foreach ( ryvve_fcs_calculators() as $key => $calc ) : ?>
				<tr>
					<td><?php echo esc_html( $calc['label'] ); ?></td>
					<td><code>[ryvve_calculator type="<?php echo esc_attr( $key ); ?>"]</code></td>
				</tr>
			<?php endforeach; ?>
			</tbody>
		</table>
		<p class="description">
			<?php esc_html_e( 'Optional per calculator: theme="light|dark|auto" units="us|metric" accent="#0a84ff" title="no".', 'ryvve-for-car-sites' ); ?>
		</p>

		<form method="post" action="options.php">
			<?php settings_fields( 'ryvve_fcs' ); ?>
			<h2><?php esc_html_e( 'Defaults', 'ryvve-for-car-sites' ); ?></h2>
			<table class="form-table" role="presentation">
				<tr>
					<th scope="row"><label for="ryvve-fcs-theme"><?php esc_html_e( 'Theme', 'ryvve-for-car-sites' ); ?></label></th>
					<td>
						<select id="ryvve-fcs-theme" name="<?php echo esc_attr( RYVVE_FCS_OPTION ); ?>[theme]">
							<option value="auto" <?php selected( $s['theme'], 'auto' ); ?>><?php esc_html_e( 'Match the visitor\'s device', 'ryvve-for-car-sites' ); ?></option>
							<option value="light" <?php selected( $s['theme'], 'light' ); ?>><?php esc_html_e( 'Light', 'ryvve-for-car-sites' ); ?></option>
							<option value="dark" <?php selected( $s['theme'], 'dark' ); ?>><?php esc_html_e( 'Dark', 'ryvve-for-car-sites' ); ?></option>
						</select>
					</td>
				</tr>
				<tr>
					<th scope="row"><label for="ryvve-fcs-units"><?php esc_html_e( 'Units', 'ryvve-for-car-sites' ); ?></label></th>
					<td>
						<select id="ryvve-fcs-units" name="<?php echo esc_attr( RYVVE_FCS_OPTION ); ?>[units]">
							<option value="us" <?php selected( $s['units'], 'us' ); ?>><?php esc_html_e( 'US (mph, lb, inches)', 'ryvve-for-car-sites' ); ?></option>
							<option value="metric" <?php selected( $s['units'], 'metric' ); ?>><?php esc_html_e( 'Metric (km/h, kg, mm)', 'ryvve-for-car-sites' ); ?></option>
						</select>
					</td>
				</tr>
				<tr>
					<th scope="row"><label for="ryvve-fcs-accent"><?php esc_html_e( 'Accent colour', 'ryvve-for-car-sites' ); ?></label></th>
					<td>
						<input id="ryvve-fcs-accent" type="text" class="regular-text" placeholder="#CE4A52" name="<?php echo esc_attr( RYVVE_FCS_OPTION ); ?>[accent]" value="<?php echo esc_attr( $s['accent'] ); ?>" />
						<p class="description"><?php esc_html_e( 'A hex colour that matches your brand. Leave empty for the default.', 'ryvve-for-car-sites' ); ?></p>
					</td>
				</tr>
				<tr>
					<th scope="row"><?php esc_html_e( 'Credit link', 'ryvve-for-car-sites' ); ?></th>
					<td>
						<label for="ryvve-fcs-credit">
							<input id="ryvve-fcs-credit" type="checkbox" name="<?php echo esc_attr( RYVVE_FCS_OPTION ); ?>[credit]" value="1" <?php checked( ! empty( $s['credit'] ) ); ?> />
							<?php esc_html_e( 'Show a small "by Ryvve" link under each calculator', 'ryvve-for-car-sites' ); ?>
						</label>
						<p class="description"><?php esc_html_e( 'Off by default. Turning it on is a nice way to say thanks, and it is never required.', 'ryvve-for-car-sites' ); ?></p>
					</td>
				</tr>
			</table>
			<?php submit_button(); ?>
		</form>

		<h2><?php esc_html_e( 'Run a shop?', 'ryvve-for-car-sites' ); ?></h2>
		<p>
			<?php esc_html_e( 'We are working on a "Get a quote on this setup" button that sends the visitor\'s numbers to your shop.', 'ryvve-for-car-sites' ); ?>
			<a href="https://www.ryvve.app/tools/embed/quote-requests?from=wp-plugin" target="_blank" rel="noopener"><?php esc_html_e( 'Want quote requests from this calculator?', 'ryvve-for-car-sites' ); ?></a>
		</p>
	</div>
	<?php
}
