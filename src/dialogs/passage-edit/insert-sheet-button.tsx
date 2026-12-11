import {IconCheck, IconDice, IconX} from '@tabler/icons';
import * as React from 'react';
import {useTranslation} from 'react-i18next';
import {ButtonBar} from '../../components/container/button-bar';
import {CardContent} from '../../components/container/card';
import {CardButton} from '../../components/control/card-button';
import {IconButton} from '../../components/control/icon-button';
import {Story} from '../../store/stories';
import {formulaRange, isValidFormula, storySheet} from '../../util/story-sheet';
import './insert-sound-button.css';

export type SheetChoice = 'cambiar' | 'prueba' | 'dados' | 'nombre' | 'inicio';

export interface InsertSheetButtonProps {
	disabled?: boolean;
	onInsert: (
		choice: SheetChoice,
		attribute: string,
		value: string,
		spend: boolean
	) => void;
	onOpenLibrary: () => void;
	story: Story;
}

const choices: SheetChoice[] = [
	'cambiar',
	'prueba',
	'dados',
	'nombre',
	'inicio'
];

export const InsertSheetButton: React.FC<InsertSheetButtonProps> = props => {
	const {disabled, onInsert, onOpenLibrary, story} = props;
	const [open, setOpen] = React.useState(false);
	const [choice, setChoice] = React.useState<SheetChoice>('cambiar');
	const [attribute, setAttribute] = React.useState('');
	const [amount, setAmount] = React.useState('-1');
	const [dice, setDice] = React.useState('1d6');
	const [spend, setSpend] = React.useState(false);
	const {t} = useTranslation();
	const attributes = React.useMemo(() => storySheet(story), [story.script]);
	const chosen = attributes.some(a => a.nombre === attribute)
		? attribute
		: (attributes[0]?.nombre ?? '');
	const needsAttribute = choice === 'cambiar' || choice === 'prueba';
	const valid =
		choice === 'nombre' || choice === 'inicio'
			? true
			: choice === 'dados'
				? isValidFormula(dice) && formulaRange(dice) !== undefined
				: choice === 'cambiar'
					? /^[+-]?\s*(\d+|\d*d\d+)$/i.test(amount.trim()) && chosen !== ''
					: chosen !== '';

	function handleSubmit(event: React.FormEvent) {
		event.preventDefault();

		if (!valid) {
			return;
		}

		onInsert(
			choice,
			chosen,
			choice === 'dados' ? dice.trim() : amount.trim(),
			spend
		);
		setOpen(false);
	}

	return (
		<span className="insert-sound-button">
			<CardButton
				ariaLabel={t('dialogs.passageEdit.visual.sheet.insert')}
				disabled={disabled}
				icon={<IconDice />}
				label={t('dialogs.passageEdit.visual.sheet.label')}
				onChangeOpen={setOpen}
				open={open}
			>
				<form onSubmit={handleSubmit}>
					<CardContent>
						<label>
							{t('dialogs.passageEdit.visual.sheet.action')}
							<select
								onChange={e => setChoice(e.target.value as SheetChoice)}
								value={choice}
							>
								{choices.map(value => (
									<option key={value} value={value}>
										{t(`dialogs.passageEdit.visual.sheet.choices.${value}`)}
									</option>
								))}
							</select>
						</label>
						<p className="insert-sound-hint">
							{t(`dialogs.passageEdit.visual.sheet.hints.${choice}`)}
						</p>
						{needsAttribute &&
							(attributes.length === 0 ? (
								<p>{t('dialogs.passageEdit.visual.sheet.noAttributes')}</p>
							) : (
								<label>
									{t('dialogs.passageEdit.visual.sheet.attribute')}
									<select
										onChange={e => setAttribute(e.target.value)}
										value={chosen}
									>
										{attributes.map(a => (
											<option key={a.nombre} value={a.nombre}>
												{a.nombre}
											</option>
										))}
									</select>
								</label>
							))}
						{choice === 'cambiar' && (
							<label>
								{t('dialogs.passageEdit.visual.sheet.amount')}
								<input
									onChange={e => setAmount(e.target.value)}
									type="text"
									value={amount}
								/>
								<span className="insert-sound-hint">
									{t('dialogs.passageEdit.visual.sheet.amountHint')}
								</span>
							</label>
						)}
						{choice === 'dados' && (
							<label>
								{t('dialogs.passageEdit.visual.sheet.dice')}
								<input
									onChange={e => setDice(e.target.value)}
									type="text"
									value={dice}
								/>
							</label>
						)}
						{choice === 'prueba' && (
							<label style={{flexDirection: 'row', alignItems: 'center'}}>
								<input
									checked={spend}
									onChange={e => setSpend(e.target.checked)}
									type="checkbox"
								/>
								{t('dialogs.passageEdit.visual.sheet.spend')}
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
							{t('dialogs.passageEdit.visual.sheet.openLibrary')}
						</button>
					</CardContent>
					<ButtonBar>
						<IconButton
							buttonType="submit"
							disabled={!valid}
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
