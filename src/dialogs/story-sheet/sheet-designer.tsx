import {
	IconArrowDown,
	IconArrowUp,
	IconGripVertical,
	IconPhoto,
	IconPlus,
	IconTrash
} from '@tabler/icons';
import * as React from 'react';
import {useTranslation} from 'react-i18next';
import {Story} from '../../store/stories';
import {shrinkImage} from '../../util/shrink-image';
import {storyItemGroups, storyItems} from '../../util/story-items';
import {
	formulaRange,
	newPiece,
	SheetAttribute,
	SheetDesign,
	SheetPiece,
	SheetPieceType,
	sheetBorders,
	sheetFonts,
	sheetPieceTypes,
	SheetShare,
	SheetTexts
} from '../../util/story-sheet';
import {sheetRendererCode} from '../../util/story-sheet-renderer';
import {
	SheetTemplateId,
	sheetTemplateIds
} from '../../util/story-sheet-templates';
import './sheet-designer.css';

export interface SheetDesignerProps {
	attributes: SheetAttribute[];
	design: SheetDesign;
	onApplyTemplate: (id: SheetTemplateId) => void;
	onChange: (design: SheetDesign) => void;
	shares: SheetShare[];
	story: Story;
	texts: SheetTexts;
}

type Renderer = (
	host: HTMLElement,
	design: SheetDesign,
	attributes: SheetAttribute[],
	data: unknown,
	hooks: unknown,
	texts: SheetTexts
) => void;

// The same code that draws the sheet in the published story.
const render: Renderer = new Function(
	`${sheetRendererCode}; return twineFichaRender;`
)();

function fileToDataUri(file: Blob) {
	return new Promise<string>((resolve, reject) => {
		const reader = new FileReader();

		reader.onload = () => resolve(reader.result as string);
		reader.onerror = () => reject(new Error('The file could not be read'));
		reader.readAsDataURL(file);
	});
}

export const SheetDesigner: React.FC<SheetDesignerProps> = props => {
	const {attributes, design, onApplyTemplate, onChange, shares, story, texts} =
		props;
	const {t} = useTranslation();
	const [mode, setMode] = React.useState<'crear' | 'juego'>('juego');
	const [template, setTemplate] = React.useState<SheetTemplateId>('fantasia');
	const [newType, setNewType] = React.useState<SheetPieceType>('atributo');
	const [message, setMessage] = React.useState<string>();
	const previewRef = React.useRef<HTMLDivElement>(null);
	const fileInput = React.useRef<HTMLInputElement>(null);
	const fileFor = React.useRef<string>();
	const [dragging, setDragging] = React.useState<number>();
	const [dropOver, setDropOver] = React.useState<number>();
	const items = React.useMemo(() => storyItems(story), [story.script]);
	const groups = React.useMemo(() => storyItemGroups(story), [story.script]);

	React.useEffect(() => {
		const host = previewRef.current;

		if (!host) {
			return;
		}

		const values: Record<string, {ini: number; act: number}> = {};

		for (const attribute of attributes) {
			const range = formulaRange(attribute.formula) ?? [6, 6];
			const ini = Math.round((range[0] + range[1]) / 2);

			values[attribute.nombre] = {
				ini,
				act: Math.max(0, ini - Math.ceil(ini / 4))
			};
		}

		// Shared points: a sample one point short, to show the warning style.

		const draft: Record<string, string> = {};

		for (const share of shares) {
			const each = Math.floor(share.total / share.atributos.length);

			share.atributos.forEach((name, index) => {
				draft[name] = String(Math.max(0, index === 0 ? each - 1 : each));
			});
		}

		render(
			host,
			design,
			attributes.map(a => ({
				...a,
				grupo: shares.find(share => share.atributos.includes(a.nombre))?.nombre
			})),
			{
				modo: mode,
				repartos: shares,
				valores: values,
				borrador: draft,
				nombre: t('dialogs.sheetDesigner.sampleName'),
				campos: {},
				marcas: {},
				grupos: {},
				objetos: items.slice(0, 8).map(item => ({
					nombre: item.nombre,
					grupo: item.grupo ?? '',
					tipo: item.tipo
				}))
			},
			{
				onValor: () => undefined,
				onCampo: () => undefined,
				onMarca: () => undefined,
				onGrupo: () => undefined,
				tirar: (name: string) => {
					const range = formulaRange(
						attributes.find(a => a.nombre === name)?.formula ?? '0'
					) ?? [0, 0];

					return Math.round((range[0] + range[1]) / 2);
				}
			},
			texts
		);
	}, [attributes, design, items, mode, shares, t, texts]);

	function setPieces(pieces: SheetPiece[]) {
		onChange({...design, bloques: pieces});
	}

	function update(id: string, props: Partial<SheetPiece>) {
		setPieces(design.bloques.map(p => (p.id === id ? {...p, ...props} : p)));
	}

	function move(index: number, offset: number) {
		const next = design.bloques.slice();
		const target = index + offset;

		if (target < 0 || target >= next.length) {
			return;
		}

		[next[index], next[target]] = [next[target], next[index]];
		setPieces(next);
	}

	function moveTo(from: number, to: number) {
		if (from === to || to < 0 || to >= design.bloques.length) {
			return;
		}

		const next = design.bloques.slice();
		const [piece] = next.splice(from, 1);

		next.splice(to, 0, piece);
		setPieces(next);
	}

	async function attach(file: File | undefined) {
		const id = fileFor.current;

		if (!file || !id) {
			return;
		}

		if (!file.type.startsWith('image/')) {
			setMessage(t('dialogs.sheetDesigner.notImage'));
			return;
		}

		try {
			setMessage(undefined);
			update(id, {
				imagen: await shrinkImage(await fileToDataUri(file), {
					maxSize: 900,
					quality: 0.8
				})
			});
		} catch (e) {
			setMessage((e as Error).message);
		}
	}

	function attributeSelect(piece: SheetPiece) {
		return (
			<label>
				{t('dialogs.sheetDesigner.attribute')}
				<select
					onChange={e => update(piece.id, {atributo: e.target.value})}
					value={piece.atributo ?? ''}
				>
					{!attributes.some(a => a.nombre === piece.atributo) && (
						<option value={piece.atributo ?? ''}>
							{piece.atributo ? `⚠ ${piece.atributo}` : '—'}
						</option>
					)}
					{attributes.map(a => (
						<option key={a.nombre} value={a.nombre}>
							{a.nombre}
						</option>
					))}
				</select>
			</label>
		);
	}

	function text(
		piece: SheetPiece,
		key: 'etiqueta' | 'titulo' | 'subtitulo' | 'campos',
		label: string
	) {
		return (
			<label>
				{label}
				<input
					onChange={e => update(piece.id, {[key]: e.target.value})}
					type="text"
					value={piece[key] ?? ''}
				/>
			</label>
		);
	}

	function number(
		piece: SheetPiece,
		key: 'cantidad' | 'lineas' | 'filas' | 'maximo' | 'inicial',
		label: string,
		min: number,
		max: number
	) {
		return (
			<label>
				{label}
				<input
					max={max}
					min={min}
					onChange={e =>
						update(piece.id, {
							[key]: Math.max(
								min,
								Math.min(max, parseInt(e.target.value, 10) || min)
							)
						})
					}
					type="number"
					value={piece[key] ?? min}
				/>
			</label>
		);
	}

	function image(piece: SheetPiece) {
		return (
			<div className="sheet-designer-image">
				{piece.imagen && <img alt="" src={piece.imagen} />}
				<button
					onClick={() => {
						fileFor.current = piece.id;
						fileInput.current?.click();
					}}
					type="button"
				>
					<IconPhoto size={14} /> {t('dialogs.sheetDesigner.attachImage')}
				</button>
				{piece.imagen && (
					<button
						onClick={() => update(piece.id, {imagen: undefined})}
						type="button"
					>
						{t('dialogs.sheetDesigner.removeImage')}
					</button>
				)}
			</div>
		);
	}

	function fields(piece: SheetPiece) {
		switch (piece.tipo) {
			case 'cabecera':
				return (
					<>
						{text(piece, 'titulo', t('dialogs.sheetDesigner.title'))}
						{text(piece, 'subtitulo', t('dialogs.sheetDesigner.subtitle'))}
						{image(piece)}
					</>
				);
			case 'texto':
				return (
					<>
						{text(piece, 'etiqueta', t('dialogs.sheetDesigner.label'))}
						<label className="sheet-designer-check">
							<input
								checked={piece.clave === 'nombre'}
								onChange={e =>
									update(piece.id, {
										clave: e.target.checked ? 'nombre' : piece.id
									})
								}
								type="checkbox"
							/>
							{t('dialogs.sheetDesigner.isName')}
						</label>
					</>
				);
			case 'atributo':
				return (
					<>
						{attributeSelect(piece)}
						{text(piece, 'etiqueta', t('dialogs.sheetDesigner.labelOptional'))}
						<label>
							{t('dialogs.sheetDesigner.style')}
							<select
								onChange={e => update(piece.id, {estilo: e.target.value})}
								value={piece.estilo ?? 'caja'}
							>
								<option value="caja">
									{t('dialogs.sheetDesigner.styles.caja')}
								</option>
								<option value="linea">
									{t('dialogs.sheetDesigner.styles.linea')}
								</option>
							</select>
						</label>
					</>
				);
			case 'contador':
				return (
					<>
						{attributeSelect(piece)}
						{text(piece, 'etiqueta', t('dialogs.sheetDesigner.labelOptional'))}
						<label>
							{t('dialogs.sheetDesigner.style')}
							<select
								onChange={e => update(piece.id, {estilo: e.target.value})}
								value={piece.estilo ?? 'casillas'}
							>
								<option value="casillas">
									{t('dialogs.sheetDesigner.styles.casillas')}
								</option>
								<option value="barra">
									{t('dialogs.sheetDesigner.styles.barra')}
								</option>
							</select>
						</label>
					</>
				);
			case 'casillas':
				return (
					<>
						{text(piece, 'etiqueta', t('dialogs.sheetDesigner.label'))}
						{number(piece, 'cantidad', t('dialogs.sheetDesigner.count'), 1, 60)}
						<label className="sheet-designer-check">
							<input
								checked={piece.numeradas ?? false}
								onChange={e => update(piece.id, {numeradas: e.target.checked})}
								type="checkbox"
							/>
							{t('dialogs.sheetDesigner.numbered')}
						</label>
						<label className="sheet-designer-check">
							<input
								checked={piece.redondas ?? false}
								onChange={e => update(piece.id, {redondas: e.target.checked})}
								type="checkbox"
							/>
							{t('dialogs.sheetDesigner.round')}
						</label>
					</>
				);
			case 'objetos':
				return (
					<>
						{text(piece, 'etiqueta', t('dialogs.sheetDesigner.label'))}
						<label>
							{t('dialogs.sheetDesigner.group')}
							<select
								onChange={e =>
									update(piece.id, {grupo: e.target.value || undefined})
								}
								value={piece.grupo ?? ''}
							>
								<option value="">{t('dialogs.sheetDesigner.allGroups')}</option>
								{groups.map(group => (
									<option key={group.nombre} value={group.nombre}>
										{group.nombre}
									</option>
								))}
							</select>
						</label>
						{number(piece, 'lineas', t('dialogs.sheetDesigner.lines'), 1, 30)}
					</>
				);
			case 'notas':
				return (
					<>
						{text(piece, 'etiqueta', t('dialogs.sheetDesigner.label'))}
						{number(piece, 'filas', t('dialogs.sheetDesigner.rows'), 2, 30)}
					</>
				);
			case 'grupo':
				return (
					<>
						{text(piece, 'etiqueta', t('dialogs.sheetDesigner.label'))}
						{text(piece, 'subtitulo', t('dialogs.sheetDesigner.memberName'))}
						{text(piece, 'campos', t('dialogs.sheetDesigner.memberFields'))}
						{number(
							piece,
							'inicial',
							t('dialogs.sheetDesigner.membersStart'),
							0,
							30
						)}
						{number(
							piece,
							'maximo',
							t('dialogs.sheetDesigner.membersMax'),
							1,
							30
						)}
					</>
				);
			case 'imagen':
				return (
					<>
						{text(piece, 'etiqueta', t('dialogs.sheetDesigner.altText'))}
						{image(piece)}
					</>
				);
			default:
				return (
					<label>
						{t('dialogs.sheetDesigner.fixedText')}
						<textarea
							onChange={e => update(piece.id, {texto: e.target.value})}
							rows={3}
							value={piece.texto ?? ''}
						/>
					</label>
				);
		}
	}

	return (
		<div className="sheet-designer">
			<input
				accept="image/*"
				hidden
				onChange={e => {
					attach(e.target.files?.[0]);
					e.target.value = '';
				}}
				ref={fileInput}
				type="file"
			/>
			<p>{t('dialogs.sheetDesigner.intro')}</p>
			<div className="sheet-designer-row">
				<label>
					{t('dialogs.sheetDesigner.template')}
					<select
						onChange={e => setTemplate(e.target.value as SheetTemplateId)}
						value={template}
					>
						{sheetTemplateIds.map(id => (
							<option key={id} value={id}>
								{t(`dialogs.sheetDesigner.templates.${id}`)}
							</option>
						))}
					</select>
				</label>
				<button
					onClick={() => {
						if (window.confirm(t('dialogs.sheetDesigner.confirmTemplate'))) {
							onApplyTemplate(template);
						}
					}}
					type="button"
				>
					{t('dialogs.sheetDesigner.useTemplate')}
				</button>
			</div>
			<fieldset className="sheet-designer-theme">
				<legend>{t('dialogs.sheetDesigner.theme')}</legend>
				{(['acento', 'fondo', 'tinta'] as const).map(key => (
					<label key={key}>
						{t(`dialogs.sheetDesigner.colors.${key}`)}
						<input
							onChange={e =>
								onChange({
									...design,
									tema: {...design.tema, [key]: e.target.value}
								})
							}
							type="color"
							value={design.tema[key]}
						/>
					</label>
				))}
				<label>
					{t('dialogs.sheetDesigner.border')}
					<select
						onChange={e =>
							onChange({
								...design,
								tema: {...design.tema, borde: e.target.value as never}
							})
						}
						value={design.tema.borde}
					>
						{sheetBorders.map(value => (
							<option key={value} value={value}>
								{t(`dialogs.sheetDesigner.borders.${value}`)}
							</option>
						))}
					</select>
				</label>
				<label>
					{t('dialogs.sheetDesigner.font')}
					<select
						onChange={e =>
							onChange({
								...design,
								tema: {...design.tema, fuente: e.target.value as never}
							})
						}
						value={design.tema.fuente}
					>
						{sheetFonts.map(value => (
							<option key={value} value={value}>
								{t(`dialogs.sheetDesigner.fonts.${value}`)}
							</option>
						))}
					</select>
				</label>
			</fieldset>
			<div className="sheet-designer-preview-head">
				<strong>{t('dialogs.sheetDesigner.preview')}</strong>
				<span>
					<button
						aria-pressed={mode === 'crear'}
						className={mode === 'crear' ? 'active' : ''}
						onClick={() => setMode('crear')}
						type="button"
					>
						{t('dialogs.sheetDesigner.modeCreate')}
					</button>
					<button
						aria-pressed={mode === 'juego'}
						className={mode === 'juego' ? 'active' : ''}
						onClick={() => setMode('juego')}
						type="button"
					>
						{t('dialogs.sheetDesigner.modePlay')}
					</button>
				</span>
			</div>
			<div className="sheet-designer-preview" ref={previewRef} />
			{message && <p className="sheet-designer-warning">{message}</p>}
			<h4>{t('dialogs.sheetDesigner.blocks')}</h4>
			<ol className="sheet-designer-blocks">
				{design.bloques.map((piece, index) => (
					<li
						className={
							dragging !== undefined && dropOver === index && dragging !== index
								? 'sheet-designer-drop'
								: undefined
						}
						key={piece.id}
						onDragOver={e => {
							if (dragging !== undefined) {
								e.preventDefault();
								setDropOver(index);
							}
						}}
						onDrop={e => {
							e.preventDefault();

							if (dragging !== undefined) {
								moveTo(dragging, index);
							}

							setDragging(undefined);
							setDropOver(undefined);
						}}
					>
						<div className="sheet-designer-block-head">
							<span
								aria-label={t('dialogs.sheetDesigner.drag')}
								className="sheet-designer-grip"
								draggable
								onDragEnd={() => {
									setDragging(undefined);
									setDropOver(undefined);
								}}
								onDragStart={e => {
									e.dataTransfer.effectAllowed = 'move';
									e.dataTransfer.setData('text/plain', piece.id);
									setDragging(index);
								}}
								role="img"
								title={t('dialogs.sheetDesigner.drag')}
							>
								<IconGripVertical size={16} />
							</span>
							<strong>{t(`dialogs.sheetDesigner.types.${piece.tipo}`)}</strong>
							<label>
								{t('dialogs.sheetDesigner.width')}
								<select
									onChange={e =>
										update(piece.id, {ancho: parseInt(e.target.value, 10)})
									}
									value={piece.ancho}
								>
									{Array.from({length: 12}, (_, n) => n + 1).map(n => (
										<option key={n} value={n}>
											{n}/12
										</option>
									))}
								</select>
							</label>
							<button
								aria-label={t('dialogs.sheetDesigner.moveUp')}
								disabled={index === 0}
								onClick={() => move(index, -1)}
								type="button"
							>
								<IconArrowUp size={14} />
							</button>
							<button
								aria-label={t('dialogs.sheetDesigner.moveDown')}
								disabled={index === design.bloques.length - 1}
								onClick={() => move(index, 1)}
								type="button"
							>
								<IconArrowDown size={14} />
							</button>
							<button
								aria-label={t('dialogs.sheetDesigner.removeBlock')}
								onClick={() =>
									setPieces(design.bloques.filter(p => p.id !== piece.id))
								}
								type="button"
							>
								<IconTrash size={14} />
							</button>
						</div>
						<div className="sheet-designer-fields">{fields(piece)}</div>
					</li>
				))}
			</ol>
			<div className="sheet-designer-row">
				<label>
					{t('dialogs.sheetDesigner.addBlock')}
					<select
						onChange={e => setNewType(e.target.value as SheetPieceType)}
						value={newType}
					>
						{sheetPieceTypes.map(type => (
							<option key={type} value={type}>
								{t(`dialogs.sheetDesigner.types.${type}`)}
							</option>
						))}
					</select>
				</label>
				<button
					onClick={() =>
						setPieces([
							...design.bloques,
							newPiece(newType, {
								...(newType === 'atributo' || newType === 'contador'
									? {atributo: attributes[0]?.nombre ?? ''}
									: {}),
								...(newType === 'texto'
									? {etiqueta: t('dialogs.sheetDesigner.newField')}
									: {})
							})
						])
					}
					type="button"
				>
					<IconPlus size={14} /> {t('dialogs.sheetDesigner.add')}
				</button>
			</div>
		</div>
	);
};
