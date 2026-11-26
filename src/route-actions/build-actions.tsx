import {
	IconEyeglass,
	IconFileText,
	IconFileZip,
	IconPlayerPlay,
	IconTool,
	IconX
} from '@tabler/icons';
import * as React from 'react';
import {useTranslation} from 'react-i18next/';
import {ButtonBar} from '../components/container/button-bar';
import {CardContent} from '../components/container/card';
import {CardButton} from '../components/control/card-button';
import {IconButton} from '../components/control/icon-button';
import {IconFileTwee} from '../components/image/icon';
import {storyFileName} from '../electron/shared';
import {Story} from '../store/stories';
import {usePublishing} from '../store/use-publishing';
import {useStoryLaunch} from '../store/use-story-launch';
import {saveHtml, saveTwee} from '../util/save-file';
import {storyToTwee} from '../util/twee';
import {saveAs} from 'file-saver';
import {
	browserImageFetcher,
	createExportZip,
	ImageFetcher,
	ImageSourceRecord
} from '../util/export-with-images';
import {
	createUntitledPassage,
	updatePassage,
	useStoriesContext
} from '../store/stories';
import {TwineElectronWindow} from '../electron/shared';
import {sourcesPassageName} from '../util/story-images';

function imageFetcher(): ImageFetcher {
	const {twineElectron} = window as TwineElectronWindow;

	if (twineElectron?.fetchImage) {
		return async url => {
			const {data, mimeType} = await twineElectron.fetchImage(url);

			return {bytes: new Uint8Array(data), mimeType};
		};
	}

	return browserImageFetcher;
}

export interface BuildActionsProps {
	story?: Story;
}

export const BuildActions: React.FC<BuildActionsProps> = ({story}) => {
	const {publishStory, publishStoryWithImages} = usePublishing();
	const {dispatch: storiesDispatch} = useStoriesContext();
	const [zipBusy, setZipBusy] = React.useState(false);
	const [zipReport, setZipReport] = React.useState<{
		error?: Error;
		sources?: ImageSourceRecord[];
	}>();
	const [playError, setPlayError] = React.useState<Error>();
	const [proofError, setProofError] = React.useState<Error>();
	const [publishError, setPublishError] = React.useState<Error>();
	const [testError, setTestError] = React.useState<Error>();
	const {playStory, proofStory, testStory} = useStoryLaunch();
	const {t} = useTranslation();

	function resetErrors() {
		setPlayError(undefined);
		setProofError(undefined);
		setPublishError(undefined);
		setTestError(undefined);
		setZipReport(undefined);
	}

	async function handlePublishZip() {
		if (!story) {
			throw new Error('No story provided to publish');
		}

		resetErrors();
		setZipBusy(true);

		try {
			const {html, result} = await publishStoryWithImages(
				story.id,
				imageFetcher()
			);

			// Keep the image sources in the story itself, too.

			if (result.sourcesPassageText !== undefined) {
				const existing = story.passages.find(
					p => p.name === sourcesPassageName
				);

				if (existing) {
					if (existing.text !== result.sourcesPassageText) {
						storiesDispatch(
							updatePassage(
								story,
								existing,
								{text: result.sourcesPassageText},
								{dontUpdateOthers: true}
							)
						);
					}
				} else {
					const action = createUntitledPassage(story, 0, 0);

					storiesDispatch({
						...action,
						props: {
							...action.props,
							name: sourcesPassageName,
							text: result.sourcesPassageText
						}
					});
				}
			}

			saveAs(
				await createExportZip(html, result.files),
				storyFileName(story, '.zip')
			);
			setZipReport({sources: result.sources});
		} catch (error) {
			setZipReport({error: error as Error});
		} finally {
			setZipBusy(false);
		}
	}

	async function handlePlay() {
		if (!story) {
			throw new Error('No story provided to publish');
		}

		resetErrors();

		try {
			await playStory(story.id);
		} catch (error) {
			setPlayError(error as Error);
		}
	}

	async function handleProof() {
		if (!story) {
			throw new Error('No story provided to publish');
		}

		resetErrors();

		try {
			await proofStory(story.id);
		} catch (error) {
			setProofError(error as Error);
		}
	}

	async function handlePublishFile() {
		if (!story) {
			throw new Error('No story provided to publish');
		}

		resetErrors();

		try {
			saveHtml(await publishStory(story.id), storyFileName(story));
		} catch (error) {
			setPublishError(error as Error);
		}
	}

	async function handleTest() {
		if (!story) {
			throw new Error('No story provided to publish');
		}

		resetErrors();

		try {
			await testStory(story.id);
		} catch (error) {
			setTestError(error as Error);
		}
	}

	function handleExportAsTwee() {
		if (!story) {
			throw new Error('No story provided to export');
		}

		saveTwee(storyToTwee(story), storyFileName(story, '.twee'));
	}

	return (
		<ButtonBar>
			<CardButton
				ariaLabel={testError?.message ?? ''}
				disabled={!story}
				icon={<IconTool />}
				label={t('routeActions.build.test')}
				onChangeOpen={() => setTestError(undefined)}
				onClick={handleTest}
				open={!!testError}
			>
				<CardContent>
					<p>{testError?.message}</p>
					<IconButton
						icon={<IconX />}
						label={t('common.close')}
						onClick={() => setTestError(undefined)}
						variant="primary"
					/>
				</CardContent>
			</CardButton>
			<CardButton
				ariaLabel={playError?.message ?? ''}
				disabled={!story}
				icon={<IconPlayerPlay />}
				label={t('routeActions.build.play')}
				onChangeOpen={() => setPlayError(undefined)}
				onClick={handlePlay}
				open={!!playError}
			>
				<CardContent>
					<p>{playError?.message}</p>
					<IconButton
						icon={<IconX />}
						label={t('common.close')}
						onClick={() => setPlayError(undefined)}
						variant="primary"
					/>
				</CardContent>
			</CardButton>
			<CardButton
				ariaLabel={proofError?.message ?? ''}
				disabled={!story}
				icon={<IconEyeglass />}
				label={t('routeActions.build.proof')}
				onChangeOpen={() => setProofError(undefined)}
				onClick={handleProof}
				open={!!proofError}
			>
				<CardContent>
					<p>{proofError?.message}</p>
					<IconButton
						icon={<IconX />}
						label={t('common.close')}
						onClick={() => setProofError(undefined)}
						variant="primary"
					/>
				</CardContent>
			</CardButton>
			<CardButton
				ariaLabel={publishError?.message ?? ''}
				disabled={!story}
				icon={<IconFileText />}
				label={t('routeActions.build.publishToFile')}
				onChangeOpen={() => setPublishError(undefined)}
				onClick={handlePublishFile}
				open={!!publishError}
			>
				<CardContent>
					<p>{publishError?.message}</p>
					<IconButton
						icon={<IconX />}
						label={t('common.close')}
						onClick={() => setPublishError(undefined)}
						variant="primary"
					/>
				</CardContent>
			</CardButton>
			<CardButton
				ariaLabel={t('routeActions.build.publishZipReport')}
				disabled={!story || zipBusy}
				icon={<IconFileZip />}
				label={
					zipBusy
						? t('routeActions.build.publishZipBusy')
						: t('routeActions.build.publishZip')
				}
				onChangeOpen={() => setZipReport(undefined)}
				onClick={handlePublishZip}
				open={!!zipReport}
			>
				<CardContent>
					{zipReport?.error ? (
						<p>{zipReport.error.message}</p>
					) : (
						<>
							<p>
								{t('routeActions.build.publishZipDone', {
									count: zipReport?.sources?.filter(s => s.kind !== 'failed')
										.length ?? 0
								})}
							</p>
							{zipReport?.sources?.some(s => s.kind === 'failed') && (
								<>
									<p>{t('routeActions.build.publishZipFailed')}</p>
									<ul className="publish-zip-failures">
										{zipReport.sources
											.filter(s => s.kind === 'failed')
											.map(s => (
												<li key={s.url}>
													{s.url} ({s.error})
												</li>
											))}
									</ul>
								</>
							)}
						</>
					)}
					<IconButton
						icon={<IconX />}
						label={t('common.close')}
						onClick={() => setZipReport(undefined)}
						variant="primary"
					/>
				</CardContent>
			</CardButton>
			<IconButton
				disabled={!story}
				icon={<IconFileTwee />}
				label={t('routeActions.build.exportAsTwee')}
				onClick={handleExportAsTwee}
			/>
		</ButtonBar>
	);
};
