<?php
/**
 * Remove the plugin's one option when the plugin is deleted.
 *
 * @package RyvveForCarSites
 */

if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
	exit;
}

delete_option( 'ryvve_fcs_settings' );
