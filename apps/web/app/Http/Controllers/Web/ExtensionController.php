<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use Illuminate\Support\Facades\File;
use Inertia\Inertia;
use Inertia\Response;
use RecursiveDirectoryIterator;
use RecursiveIteratorIterator;
use SplFileInfo;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use ZipArchive;

class ExtensionController extends Controller
{
    /**
     * Render the Chrome Extension setup guide, download center, and sync form.
     */
    public function index(): Response
    {
        $manifestPath = base_path('../extension/manifest.json');
        $version = '0.2.0';

        if (is_file($manifestPath)) {
            $decoded = json_decode((string) file_get_contents($manifestPath), true);
            if (is_array($decoded) && ! empty($decoded['version'])) {
                $version = (string) $decoded['version'];
            }
        }

        return Inertia::render('Extension/Index', [
            'extensionVersion' => $version,
        ]);
    }

    /**
     * Package apps/extension into an unpacked-ready ZIP download.
     */
    public function download(): BinaryFileResponse
    {
        $extensionDir = realpath(base_path('../extension'));
        $staticZip = public_path('downloads/toufuleads-extension.zip');

        if (! $extensionDir || ! is_dir($extensionDir) || ! class_exists(ZipArchive::class)) {
            abort_unless(is_file($staticZip), 404, 'Extension archive not found.');

            return response()->download($staticZip, 'toufuleads-extension.zip', [
                'Content-Type' => 'application/zip',
            ]);
        }

        $tempDir = storage_path('app/private');
        File::ensureDirectoryExists($tempDir);
        $zipPath = $tempDir.DIRECTORY_SEPARATOR.'toufuleads-extension-'.uniqid('', true).'.zip';

        $zip = new ZipArchive();
        $opened = $zip->open($zipPath, ZipArchive::CREATE | ZipArchive::OVERWRITE);
        abort_unless($opened === true, 500, 'Could not create extension archive.');

        $iterator = new RecursiveIteratorIterator(
            new RecursiveDirectoryIterator($extensionDir, RecursiveDirectoryIterator::SKIP_DOTS),
            RecursiveIteratorIterator::LEAVES_ONLY,
        );

        /** @var SplFileInfo $file */
        foreach ($iterator as $file) {
            if ($file->isDir()) {
                continue;
            }

            $baseName = $file->getFilename();
            if (in_array($baseName, ['.gitkeep', '.DS_Store'], true)) {
                continue;
            }

            $filePath = $file->getRealPath();
            if (! $filePath) {
                continue;
            }

            $relative = ltrim(
                str_replace('\\', '/', substr($filePath, strlen($extensionDir))),
                '/',
            );

            $zip->addFile($filePath, 'toufuleads-extension/'.$relative);
        }

        $zip->close();

        return response()
            ->download($zipPath, 'toufuleads-extension.zip', [
                'Content-Type' => 'application/zip',
            ])
            ->deleteFileAfterSend(true);
    }
}
