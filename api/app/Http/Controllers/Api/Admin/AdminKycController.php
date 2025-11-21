<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\ReviewKycRequest;
use App\Models\AuditLog;
use App\Models\KycDocument;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AdminKycController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = KycDocument::query()
            ->with('user')
            ->latest();

        if ($request->filled('status')) {
            $status = $request->string('status')->toString();
            if (in_array($status, ['pending', 'approved', 'rejected'], true)) {
                $query->where('status', $status);
            }
        }

        $perPage = (int) min(max($request->integer('per_page', 20), 1), 100);

        return response()->json(
            $query->paginate($perPage)->withQueryString()
        );
    }

    public function review(ReviewKycRequest $request, KycDocument $document): JsonResponse
    {
        $data = $request->validated();
        $document->fill([
            'status' => $data['status'],
            'reviewer_id' => $request->user()->id,
            'reviewed_at' => now(),
            'notes' => $data['notes'] ?? $document->notes,
        ])->save();

        $document->user->forceFill([
            'kyc_status' => $data['status'],
        ])->save();

        AuditLog::create([
            'actor_user_id' => $request->user()->id,
            'action' => 'kyc.reviewed',
            'target_type' => KycDocument::class,
            'target_id' => $document->id,
            'ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
            'metadata' => ['status' => $data['status']],
        ]);

        return response()->json([
            'document' => $document->load('user'),
        ]);
    }

    public function download(Request $request, KycDocument $document): StreamedResponse
    {
        $disk = $document->storage_disk ?: 'secure';

        $filesystem = Storage::disk($disk);

        if (! $filesystem->exists($document->file_path)) {
            abort(404, 'Document not found.');
        }

        $stream = $filesystem->readStream($document->file_path);

        if (! $stream) {
            abort(404, 'Document not found.');
        }

        $mimeType = $document->metadata['mime_type'] ?? 'application/octet-stream';

        AuditLog::create([
            'actor_user_id' => $request->user()->id,
            'action' => 'kyc.downloaded',
            'target_type' => KycDocument::class,
            'target_id' => $document->id,
            'ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->streamDownload(function () use ($stream) {
            fpassthru($stream);
            if (is_resource($stream)) {
                fclose($stream);
            }
        }, $document->original_filename, [
            'Content-Type' => $mimeType,
        ]);
    }
}
