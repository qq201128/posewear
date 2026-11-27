package assets

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
	"sync"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/credentials"
	"github.com/aws/aws-sdk-go-v2/service/s3"
	"github.com/aws/smithy-go"
)

type R2Options struct {
	Endpoint, AccessKey, SecretKey, Bucket, Root, Journal string
	Workers                                               int
}

func R2FromEnv(root string, workers int) R2Options {
	return R2Options{os.Getenv("POSEWEAR_R2_ENDPOINT"), os.Getenv("POSEWEAR_R2_ACCESS_KEY_ID"), os.Getenv("POSEWEAR_R2_SECRET_ACCESS_KEY"), os.Getenv("POSEWEAR_R2_BUCKET"), root, filepath.Join(root, ".r2-journal"), workers}
}
func SyncR2(ctx context.Context, o R2Options) error {
	if o.Endpoint == "" || o.AccessKey == "" || o.SecretKey == "" || o.Bucket == "" {
		return errors.New("R2 endpoint, access key, secret and bucket must be configured")
	}
	if o.Workers < 1 || o.Workers > 8 {
		return errors.New("R2 workers must be 1–8")
	}
	client := s3.NewFromConfig(aws.Config{Region: "auto", Credentials: credentials.NewStaticCredentialsProvider(o.AccessKey, o.SecretKey, "")}, func(c *s3.Options) { c.BaseEndpoint = aws.String(o.Endpoint); c.UsePathStyle = true })
	keys := []string{}
	if e := filepath.WalkDir(o.Root, func(p string, d os.DirEntry, e error) error {
		if e != nil {
			return e
		}
		if d.IsDir() {
			return nil
		}
		if strings.HasPrefix(d.Name(), ".r2-journal") {
			return nil
		}
		rel, e := relative(o.Root, p)
		if e == nil {
			keys = append(keys, rel)
		}
		return e
	}); e != nil {
		return e
	}
	journal, e := os.OpenFile(o.Journal, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0600)
	if e != nil {
		return e
	}
	defer journal.Close()
	var lock sync.Mutex
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	queue := make(chan string)
	var wg sync.WaitGroup
	var first error
	var once sync.Once
	upload := func(key string) error {
		p, e := Inside(o.Root, key)
		if e != nil {
			return e
		}
		b, e := os.ReadFile(p)
		if e != nil {
			return e
		}
		digest := Digest(b)
		head, e := client.HeadObject(ctx, &s3.HeadObjectInput{Bucket: aws.String(o.Bucket), Key: aws.String(key)})
		if e == nil {
			stored := head.Metadata["sha256"]
			if stored == "" {
				r, e := client.GetObject(ctx, &s3.GetObjectInput{Bucket: aws.String(o.Bucket), Key: aws.String(key)})
				if e != nil {
					return e
				}
				data, e := io.ReadAll(io.LimitReader(r.Body, int64(len(b))+1))
				r.Body.Close()
				if e != nil {
					return e
				}
				stored = Digest(data)
			}
			if stored != digest {
				return fmt.Errorf("immutable R2 object differs; use a new key: %s", key)
			}
		} else {
			var api smithy.APIError
			if !errors.As(e, &api) || (api.ErrorCode() != "NotFound" && api.ErrorCode() != "NoSuchKey") {
				return e
			}
			ct := "application/octet-stream"
			switch strings.ToLower(filepath.Ext(key)) {
			case ".webp":
				ct = "image/webp"
			case ".png":
				ct = "image/png"
			case ".jpg", ".jpeg":
				ct = "image/jpeg"
			case ".json":
				ct = "application/json"
			case ".svg":
				ct = "image/svg+xml"
			}
			_, e = client.PutObject(ctx, &s3.PutObjectInput{Bucket: aws.String(o.Bucket), Key: aws.String(key), Body: bytes.NewReader(b), ContentType: aws.String(ct), CacheControl: aws.String("public, max-age=31536000, immutable"), Metadata: map[string]string{"sha256": digest}})
			if e != nil {
				return e
			}
		}
		row, _ := json.Marshal([]string{o.Endpoint, o.Bucket, key, digest})
		lock.Lock()
		defer lock.Unlock()
		_, e = journal.Write(append(row, '\n'))
		if e != nil {
			return e
		}
		return journal.Sync()
	}
	for i := 0; i < o.Workers; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for key := range queue {
				if e := upload(key); e != nil {
					once.Do(func() { first = e; cancel() })
				}
			}
		}()
	}
send:
	for _, key := range keys {
		select {
		case queue <- key:
		case <-ctx.Done():
			break send
		}
	}
	close(queue)
	wg.Wait()
	if first != nil {
		return first
	}
	return ctx.Err()
}
