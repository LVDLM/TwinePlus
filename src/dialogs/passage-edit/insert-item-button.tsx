import {IconBackpack, IconCheck, IconX} from '@tabler/icons';
import * as React from 'react';
import {useTranslation} from 'react-i18next';
import {ButtonBar} from '../../components/container/button-bar';
import {CardContent} from '../../components/container/card';
import {CardButton} from '../../components/control/card-button';
import {IconButton} from '../../components/control/icon-button';
import {Story} from '../../store/stories';
import {ItemAction, ItemGate, storyItems} from '../../util/story-items';
import './insert-sound-button.css';

export type InsertItemChoice = ItemAction | ItemGate;

export interface InsertItemButtonProps {
	disabled?: boolean;
	onInsert: (choice: InsertItemChoice, item: string, gray: boolean) => void;
	onOpenLibrary: () => void;
	story: Story;
}

const choices: InsertItemChoice[] = ['dar', 'quitar', 'requiere', 'excluye'];

export const InsertItemButton: React.FC<InsertItemButtonProps> = props => {
	const {disabled, onInsert, onOpenLibrary, story} = props;
	const [open, setOpen] = React.useState(false);
	const [choice, setChoice] = React.useState<InsertItemChoice>('dar');
	const [item, setItem] = React.useState('');
	const [gray, setGray] = React.useState(false);
	const {t} = useTranslation();
	const items = React.useMemo(() => storyItems(story), [story.script]);
	const chosen = items.some(i => i.nombre === item)
		? item
		: (items[0]?.nombre ?? '');
	const isGate = choice === 'requiere' || choice === 'excluye';

	function handleSubmit(event: React.FormEvent) {
		event.preventDefault();

		if (!chosen) {
			return;
		}

		onInsert(choice, chosen, isGate && gray);
		setOpen(false);
	}

	return (
		<span className="insert-sound-button">
			<CardButton
				ariaLabel={t('dialogs.passageEdit.visual.item.insertItem')}
				disabled={disabled}
				icon={<IconBackpack />}
				label={t('dialogs.passageEdit.visual.item.label')}
				onChangeOpen={setOpen}
				open={open}
			>
				<form onSubmit={handleSubmit}>
					<CardContent>
						<label>
							{t('dialogs.passageEdit.visual.item.action')}
							<select
								onChange={e => setChoice(e.target.value as InsertItemChoice)}
								value={choice}
							>
								{choices.map(value => (
									<option key={value} value={value}>
										{t(`dialogs.passageEdit.visual.item.choices.${value}`)}
									</option>
								))}
							</select>
						</label>
						<p className="insert-sound-hint">
							{t(`dialogs.passageEdit.visual.item.hints.${choice}`)}
						</p>
						{items.length === 0 ? (
							<p>{t('dialogs.passageEdit.visual.item.noItems')}</p>
						) : (
							<label>
								{t('dialogs.passageEdit.visual.item.item')}
								<select onChange={e => setItem(e.target.value)} value={chosen}>
									{items.map(i => (
										<option key={i.nombre} value={i.nombre}>
											{i.tipo === 'mapa' ? '🗺 ' : ''}
											{i.nombre}
										</option>
									))}
								</select>
							</label>
						)}
						{isGate && (
							<label>
								{t('dialogs.passageEdit.visual.item.mode')}
								<select
									onChange={e => setGray(e.target.value === 'gris')}
									value={gray ? 'gris' : 'ocultar'}
								>
									<option value="ocultar">
										{t('dialogs.passageEdit.visual.item.modes.ocultar')}
									</option>
									<option value="gris">
										{t('dialogs.passageEdit.visual.item.modes.gris')}
									</option>
								</select>
							</label>
						)}
						<button
							className="insert-sound-library"
							onClick={() => {
								setOpen(false);
								onOpenLibrary();
							}}
							type="button"
						>
							{t('dialogs.passageEdit.visual.item.openLibrary')}
						</button>
					</CardContent>
					<ButtonBar>
						<IconButton
							buttonType="submit"
							disabled={!chosen}
							icon={<IconCheck />}
							label={t('dialogs.passageEdit.visual.insert')}
							variant="primary"
						/>
						<IconButton
							icon={<IconX />}
							label={t('common.cancel')}
							onClick={() => setOpen(false)}
						/>
					</ButtonBar>
				</form>
			</CardButton>
		</span>
	);
};
