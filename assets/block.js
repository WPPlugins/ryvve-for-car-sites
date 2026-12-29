/**
 * Editor side of the "Ryvve Car Calculator" block. Plain JS on purpose: no
 * build step, so the plugin folder is the source.
 */
( function ( wp ) {
	'use strict';

	var el = wp.element.createElement;
	var __ = wp.i18n.__;
	var InspectorControls = wp.blockEditor.InspectorControls;
	var useBlockProps = wp.blockEditor.useBlockProps;
	var PanelBody = wp.components.PanelBody;
	var SelectControl = wp.components.SelectControl;
	var TextControl = wp.components.TextControl;
	var ToggleControl = wp.components.ToggleControl;
	var Placeholder = wp.components.Placeholder;

	var calculators = window.ryvveFcsCalculators || [];

	function labelFor( type ) {
		for ( var i = 0; i < calculators.length; i++ ) {
			if ( calculators[ i ].value === type ) {
				return calculators[ i ].label;
			}
		}
		return type;
	}

	wp.blocks.registerBlockType( 'ryvve/calculator', {
		edit: function ( props ) {
			var a = props.attributes;
			var set = function ( key ) {
				return function ( value ) {
					var next = {};
					next[ key ] = value;
					props.setAttributes( next );
				};
			};

			return el(
				'div',
				useBlockProps(),
				el(
					InspectorControls,
					null,
					el(
						PanelBody,
						{ title: __( 'Calculator', 'ryvve-for-car-sites' ), initialOpen: true },
						el( SelectControl, {
							label: __( 'Calculator', 'ryvve-for-car-sites' ),
							value: a.type,
							options: calculators,
							onChange: set( 'type' ),
						} ),
						el( SelectControl, {
							label: __( 'Theme', 'ryvve-for-car-sites' ),
							value: a.theme,
							options: [
								{ value: '', label: __( 'Site default', 'ryvve-for-car-sites' ) },
								{ value: 'auto', label: __( 'Match the visitor\'s device', 'ryvve-for-car-sites' ) },
								{ value: 'light', label: __( 'Light', 'ryvve-for-car-sites' ) },
								{ value: 'dark', label: __( 'Dark', 'ryvve-for-car-sites' ) },
							],
							onChange: set( 'theme' ),
						} ),
						el( SelectControl, {
							label: __( 'Units', 'ryvve-for-car-sites' ),
							value: a.units,
							options: [
								{ value: '', label: __( 'Site default', 'ryvve-for-car-sites' ) },
								{ value: 'us', label: __( 'US (mph, lb, inches)', 'ryvve-for-car-sites' ) },
								{ value: 'metric', label: __( 'Metric (km/h, kg, mm)', 'ryvve-for-car-sites' ) },
							],
							onChange: set( 'units' ),
						} ),
						el( TextControl, {
							label: __( 'Accent colour', 'ryvve-for-car-sites' ),
							help: __( 'A hex colour such as #0a84ff. Empty uses the site default.', 'ryvve-for-car-sites' ),
							value: a.accent,
							onChange: set( 'accent' ),
						} ),
						el( ToggleControl, {
							label: __( 'Show the heading', 'ryvve-for-car-sites' ),
							checked: a.showTitle,
							onChange: set( 'showTitle' ),
						} )
					)
				),
				el(
					Placeholder,
					{
						icon: 'car',
						label: labelFor( a.type ),
						instructions: __( 'Ryvve car calculator. Visitors see the working calculator on the published page. Pick which one in the block settings.', 'ryvve-for-car-sites' ),
					},
					el( SelectControl, {
						label: __( 'Calculator', 'ryvve-for-car-sites' ),
						hideLabelFromVision: true,
						value: a.type,
						options: calculators,
						onChange: set( 'type' ),
					} )
				)
			);
		},
		save: function () {
			return null;
		},
	} );
} )( window.wp );
