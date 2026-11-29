import classNames from 'classnames';
import * as React from 'react';
import {menuItemType} from '../../util/story-template-menu';
import {
	googleFontFamily,
	googleFontUrls,
	templateStyleCss
} from '../../util/story-template-styles';
import {StoryTemplate, templateVariables} from '../../util/story-templates';
import './template-preview.css';

/**
 * Adds the stylesheets of a Google font to the document so that previews use
 * it. They are left in place afterwards, as other previews may need them.
 */
function useGoogleFont(family: string | undefined) {
	React.useEffect(() => {
		if (!family) {
			return;
		}

		for (const url of googleFontUrls(family)) {
			if (
				!Array.from(document.head.querySelectorAll('link')).some(
					link => link.getAttribute('href') === url
				)
			) {
				const link = document.createElement('link');

				link.rel = 'stylesheet';
				link.href = url;
				document.head.appendChild(link);
			}
		}
	}, [family]);
}

export interface TemplateFrameProps {
	children: React.ReactNode;
	className?: string;
	/** Converts image sources (e.g. embedded img/ files) to displayable URLs. */
	resolveImageSrc?: (src: string) => string;
	template: StoryTemplate;
}

/**
 * Lays out content as it will look in the published story: page background,
 * menu and passage box. Used by the template editor preview and by the visual
 * passage editor.
 */
export const TemplateFrame: React.FC<TemplateFrameProps> = props => {
	const {children, className, resolveImageSrc, template} = props;
	const style = React.useMemo(() => {
		const variables: Record<string, string> = templateVariables(template);

		if (template.pageBackgroundImage) {
			const src = resolveImageSrc
				? resolveImageSrc(template.pageBackgroundImage)
				: template.pageBackgroundImage;

			variables['--tpl-page-image'] = `url("${src.replace(/"/g, '\\"')}")`;
		}

		return variables as React.CSSProperties;
	}, [resolveImageSrc, template]);
	const hasMenu = template.menuPosition !== 'none';
	const styleCss = React.useMemo(() => {
		const scope = `.template-frame.style-${template.style}[data-template-id="${template.id.replace(
			/["\\]/g,
			''
		)}"]`;

		return templateStyleCss(template, {
			page: scope,
			passage: `${scope} .template-frame-box`,
			headings:
				'h1, h2, h3, .visual-heading-1, .visual-heading-2, .visual-heading-3',
			links: `${scope} .template-frame-link, ${scope} .visual-link-text`,
			linksHover: `${scope} .template-frame-link.hover, ${scope} .template-frame-link:hover`,
			menu: `${scope} .template-frame-menu`,
			menuItem: '.template-frame-menu-item',
			menuItemLinks: 'a',
			responsive: false
		});
	}, [template]);
	const fontFamily = googleFontFamily(template);

	useGoogleFont(fontFamily);

	return (
		<div
			className={classNames(
				'template-frame',
				`menu-${template.menuPosition}`,
				`style-${template.style}`,
				className
			)}
			data-template-id={template.id}
			style={style}
		>
			{styleCss && <style>{styleCss}</style>}
			{hasMenu && (
				<div aria-hidden className="template-frame-menu">
					{template.menuItems.length === 0 ? (
						<span className="template-frame-menu-empty">Menú</span>
					) : (
						template.menuItems.map((item, index) => (
							<span
								className={classNames(
									'template-frame-menu-item',
									`type-${item.type}`
								)}
								key={index}
								title={menuItemType(item.type).name}
							>
								{item.type === 'code'
									? item.label || menuItemType(item.type).name
									: item.type === 'variable'
									? `${item.label}: ${item.value ? `$${item.value.replace(/^\$/, '')}` : '?'}`
									: item.label}
							</span>
						))
					)}
				</div>
			)}
			<div className="template-frame-page">
				<div className="template-frame-box">{children}</div>
			</div>
		</div>
	);
};

export interface TemplatePreviewProps {
	template: StoryTemplate;
	resolveImageSrc?: (src: string) => string;
}

export const TemplatePreview: React.FC<TemplatePreviewProps> = props => (
	<TemplateFrame
		className="template-preview"
		resolveImageSrc={props.resolveImageSrc}
		template={props.template}
	>
		<h3>El castillo</h3>
		<p>
			Llegas al castillo al anochecer. La puerta está entreabierta y una luz
			tenue se cuela entre las piedras.
		</p>
		<p>
			<span className="template-frame-link">Entrar</span> o{' '}
			<span className="template-frame-link hover">huir</span>
		</p>
	</TemplateFrame>
);
